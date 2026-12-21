import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import type { ThemeId, ThemeGlobalSettings, LandingPageThemeId } from '@zetsite/shared';
import { LANDING_PAGE_THEME_IDS } from '@zetsite/shared/landingThemes';
import { activeThemeOf, AVAILABLE_THEME_IDS, AVAILABLE_THEMES } from '../utils/storeThemes.js';
import { MAX_CODED_BYTES, sanitizeCodedTheme } from '../utils/codedTheme.js';
import { customisedGlobalSettings, sanitizeGlobalSettings } from '../utils/themeSettings.js';

const router: RouterType = Router();

const LANDING_PAGE_THEME_ID_SET = new Set<LandingPageThemeId>(LANDING_PAGE_THEME_IDS);


// No generic design settings are seeded: until the merchant customises a
// theme, `null` is returned and each theme's own designed defaults apply
// (fonts, colors, button style) — that's what keeps themes distinct.
const ALL_THEME_IDS = AVAILABLE_THEMES.map((t) => t.id);

async function getOrCreateStoreTheme(storeId: ObjectId) {
  const db = getDb();
  const existing = await db.collection('store_themes').findOne({ storeId });
  if (existing) return { ...existing, activeThemeId: activeThemeOf(existing) };

  const now = new Date();
  const doc = {
    storeId,
    activeThemeId: 'minimal' as ThemeId,
    globalSettings: {} as Partial<Record<ThemeId, ThemeGlobalSettings>>,
    createdAt: now,
    updatedAt: now,
  };
  // Upsert, not insert: a new store's first page load fires several requests
  // at once, and a plain insert lost that race with a duplicate-key error
  // that crashed the whole service.
  await db.collection('store_themes').updateOne({ storeId }, { $setOnInsert: doc }, { upsert: true });
  return (await db.collection('store_themes').findOne({ storeId }))!;
}

router.get('/', requireAuth, async (_req: AuthenticatedRequest, res) => {
  res.json({ success: true, themes: AVAILABLE_THEMES });
});

router.get('/active', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const doc = await getOrCreateStoreTheme(storeId);
  res.json({
    success: true,
    activeThemeId: doc.activeThemeId,
    // The store shows its coded theme instead (see /coded below); activeThemeId is what it goes back to.
    codedActive: !!doc.codedActive && !!doc.coded?.published,
    globalSettings: customisedGlobalSettings(doc.globalSettings?.[doc.activeThemeId as ThemeId]),
    // Full per-theme map, so callers editing a document with its own theme
    // choice (e.g. a landing page) can look up settings for a theme other
    // than the store's current active one.
    allGlobalSettings: Object.fromEntries(ALL_THEME_IDS.map((id) => [id, customisedGlobalSettings(doc.globalSettings?.[id])])),
    // Landing pages have their own separate theme id-space and their own
    // settings storage — never mixed with the storefront map above.
    landingGlobalSettings: Object.fromEntries(
      LANDING_PAGE_THEME_IDS.map((id) => [id, customisedGlobalSettings(doc.landingGlobalSettings?.[id])]),
    ),
  });
});

router.put('/active', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { themeId } = req.body;
  if (typeof themeId !== 'string' || !AVAILABLE_THEME_IDS.has(themeId)) {
    res.status(400).json({ success: false, message: 'Unknown themeId' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  await getOrCreateStoreTheme(storeId);
  await db
    .collection('store_themes')
    .updateOne({ storeId }, { $set: { activeThemeId: themeId, codedActive: false, updatedAt: new Date() } });

  res.json({ success: true, activeThemeId: themeId });
});

// ----------------------------------------------------------- Coded theme
// A whole store theme imported as HTML (see CodedTheme). Kept as a draft the
// admin edits and a published copy shoppers see.

router.get('/coded', requireAuth, async (req: AuthenticatedRequest, res) => {
  const doc = await getOrCreateStoreTheme(new ObjectId(req.user!.storeId));
  res.json({
    success: true,
    draft: doc.coded?.draft ?? null,
    published: !!doc.coded?.published,
    publishedAt: doc.coded?.publishedAt ?? null,
    updatedAt: doc.coded?.updatedAt ?? null,
    active: !!doc.codedActive && !!doc.coded?.published,
  });
});

router.put('/coded/draft', requireAuth, async (req: AuthenticatedRequest, res) => {
  const theme = sanitizeCodedTheme(req.body?.theme);
  if (!theme) {
    res.status(400).json({ success: false, message: `The theme needs a homepage and a product page, and must stay under ${Math.round(MAX_CODED_BYTES / 1000)} KB.` });
    return;
  }
  const storeId = new ObjectId(req.user!.storeId);
  await getOrCreateStoreTheme(storeId);
  const updatedAt = new Date();
  await getDb().collection('store_themes').updateOne({ storeId }, { $set: { 'coded.draft': theme, 'coded.updatedAt': updatedAt, updatedAt } });
  res.json({ success: true, updatedAt });
});

/** Puts the draft live and makes it the store's theme. */
router.post('/coded/publish', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const doc = await getOrCreateStoreTheme(storeId);
  const draft = sanitizeCodedTheme(doc.coded?.draft);
  if (!draft) {
    res.status(400).json({ success: false, message: 'There is no theme to publish yet.' });
    return;
  }
  const publishedAt = new Date();
  await getDb()
    .collection('store_themes')
    .updateOne({ storeId }, { $set: { 'coded.published': draft, 'coded.publishedAt': publishedAt, codedActive: true, updatedAt: publishedAt } });
  res.json({ success: true, publishedAt });
});

/** Uses the published coded theme again, after another theme was chosen. */
router.post('/coded/activate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const doc = await getOrCreateStoreTheme(storeId);
  if (!doc.coded?.published) {
    res.status(400).json({ success: false, message: 'Publish the theme first.' });
    return;
  }
  await getDb().collection('store_themes').updateOne({ storeId }, { $set: { codedActive: true, updatedAt: new Date() } });
  res.json({ success: true });
});

router.put('/:themeId/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { themeId } = req.params;
  if (!AVAILABLE_THEME_IDS.has(themeId)) {
    res.status(404).json({ success: false, message: 'Unknown theme' });
    return;
  }

  const globalSettings = sanitizeGlobalSettings(req.body?.globalSettings);
  if (!globalSettings) {
    res.status(400).json({ success: false, message: 'globalSettings is required' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  await getOrCreateStoreTheme(storeId);
  await db.collection('store_themes').updateOne(
    { storeId },
    { $set: { [`globalSettings.${themeId}`]: globalSettings, updatedAt: new Date() } },
  );

  res.json({ success: true, globalSettings });
});

// Landing pages' per-theme colors/fonts, stored separately from the
// storefront's globalSettings map above (see landingGlobalSettings in
// GET /active) — the two id-spaces never share settings.
router.put('/landing/:landingThemeId/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { landingThemeId } = req.params;
  if (!LANDING_PAGE_THEME_ID_SET.has(landingThemeId as LandingPageThemeId)) {
    res.status(404).json({ success: false, message: 'Unknown landing page theme' });
    return;
  }

  const globalSettings = sanitizeGlobalSettings(req.body?.globalSettings);
  if (!globalSettings) {
    res.status(400).json({ success: false, message: 'globalSettings is required' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  await getOrCreateStoreTheme(storeId);
  await db.collection('store_themes').updateOne(
    { storeId },
    { $set: { [`landingGlobalSettings.${landingThemeId}`]: globalSettings, updatedAt: new Date() } },
  );

  res.json({ success: true, globalSettings });
});

export default router;
