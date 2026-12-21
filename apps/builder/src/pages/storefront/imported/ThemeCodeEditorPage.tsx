import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Code2, Copy, ExternalLink, FileCode, Monitor, MousePointer2, Smartphone, Tablet, Trash2, Undo2 } from 'lucide-react';
import clsx from 'clsx';
import type { CodedPartName, CodedTheme, ImportedPageSettings } from '@zetsite/shared';
import { codedNeeds, fillCoded, onSale, type CodedData, type StorefrontCollection, type StorefrontProduct } from '@zetsite/theme-kit';
import Modal from '@/components/Modal';
import { Badge, Button, IconButton, Input, PageLoading, Select, Tabs } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { uploadFile } from '@/lib/media';
import { buildStorefrontUrl } from '@/lib/storefrontLink';
import { showToast } from '@/lib/toast';
import ColorField from '@/pages/content/fields/ColorField';
import ImageField from '@/pages/content/fields/ImageField';
import CodeInput, { copyText } from './CodeInput';
import { pagePictures, pictureStem, setPicture, swapCssPicture, type PagePicture } from './parse';
import PicturesPanel from './PicturesPanel';
import { frameDocument, ID, type FromFrame, type PartKind, type ToFrame } from './preview';
import { checkTheme, importTheme, isBoundPicture, PART, PART_ORDER, themeFile, type ImportedTheme } from './themeParse';
import { codedThemeQuery } from './codedTheme';

// Editor for the store's theme made as code (CodedTheme). As in the landing
// page editor (CodeEditorPage), the working copy is a document in which every
// element carries a number (ID) and the preview frame shows the same numbers.
// The working copy holds all the theme's parts; the frame shows the header,
// one page and the footer, filled with the store's own products. What the
// store fills in carries no number, so only the theme's own words and
// pictures are edited.

type PageName = 'home' | 'product' | 'collection';

const WIDTHS = { desktop: '100%', tablet: '820px', mobile: '390px' } as const;
const MAX_UNDO = 40;
const PAGES: { value: PageName; label: string }[] = [
  { value: 'home', label: 'Homepage' },
  { value: 'product', label: 'Product' },
  { value: 'collection', label: 'Collection' },
];

interface AdminCollection {
  id: string;
  name: string;
  handle: string;
  productsCount?: number;
}

interface Status {
  published: boolean;
  active: boolean;
  /** The draft has changes shoppers don't see yet. */
  changed: boolean;
}

function openCode(theme: CodedTheme) {
  const doc = document.implementation.createHTMLDocument('');
  doc.body.innerHTML = PART_ORDER.map((name) => theme.parts[name] ?? '').join('');
  let next = 0;
  doc.body.querySelectorAll('*').forEach((el) => el.setAttribute(ID, String(next++)));
  return doc;
}

function partsOf(doc: Document): Record<CodedPartName, string> {
  return Object.fromEntries(
    PART_ORDER.map((name) => {
      const part = doc.body.querySelector(`[${PART}="${name}"]`);
      if (!part) return [name, ''];
      const copy = part.cloneNode(true) as Element;
      copy.removeAttribute(ID);
      copy.querySelectorAll(`[${ID}]`).forEach((el) => el.removeAttribute(ID));
      return [name, copy.outerHTML];
    }),
  ) as Record<CodedPartName, string>;
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** A picture of the store's buy box (CodedBuyBox in the store); keep the two alike. */
function sampleBuyBox(product: StorefrontProduct | null, bangla: boolean, background: string, color: string): string {
  const a = background || '#171717';
  const af = color || '#ffffff';
  const w = bangla ? ['পরিমাণ', 'এখনই অর্ডার করুন', 'কার্টে যোগ করুন', 'ডেলিভারি চার্জ চেকআউটে যোগ হবে। পণ্য হাতে পেয়ে টাকা দিন।'] : ['Quantity', 'Order now', 'Add to cart', 'Delivery is added at checkout. Pay when it arrives.'];
  const option = product?.options?.find((o) => o.values.length);
  const chips = option
    ? `<div style="font-size:13px;font-weight:600;margin-bottom:8px">${escape(option.name)}</div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">${option.values
        .slice(0, 8)
        .map((v, i) => `<span style="padding:8px 14px;border-radius:8px;font-size:14px;${i ? 'border:1px solid #d4d4d4' : `background:${a};color:${af}`}">${escape(v)}</span>`)
        .join('')}</div>`
    : '';
  return `<div style="all:initial;display:block;font-family:inherit;color:#171717;margin:16px 0">${chips}<div style="display:flex;align-items:center;gap:12px;font-size:13px;font-weight:600;margin-bottom:16px">${w[0]}<span style="border:1px solid #d4d4d4;border-radius:8px;padding:8px 14px">−&nbsp;&nbsp;1&nbsp;&nbsp;+</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><span style="text-align:center;padding:14px;border-radius:10px;font-weight:700;background:${a};color:${af}">${w[1]}</span><span style="text-align:center;padding:14px;border-radius:10px;font-weight:700;border:2px solid ${a};color:${a}">${w[2]}</span></div><div style="margin-top:12px;font-size:12px;color:#737373">${w[3]}</div></div>`;
}

export default function ThemeCodeEditorPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const storeSlug = user?.store?.slug ?? '';
  const storeName = user?.store?.name ?? '';
  const arrived = useLocation().state as { fixes?: string[] } | null;

  const [theme, setTheme] = useState<CodedTheme | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [fixes, setFixes] = useState(arrived?.fixes ?? []);
  const [view, setView] = useState<PageName>('home');
  const [sampleHandle, setSampleHandle] = useState('');
  const [sampleCollection, setSampleCollection] = useState('');
  const [device, setDevice] = useState<keyof typeof WIDTHS>('desktop');
  const [mode, setMode] = useState<'edit' | 'try'>('edit');
  const [picked, setPicked] = useState<{ id: string; kind: PartKind } | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');
  const [publishing, setPublishing] = useState(false);
  const [frameHtml, setFrameHtml] = useState('');
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null);

  const doc = useRef<Document>(document.implementation.createHTMLDocument(''));
  const frame = useRef<HTMLIFrameElement>(null);
  const scrollY = useRef(0);
  const showWhenReady = useRef<string | null>(null);
  const undo = useRef<{ parts: Record<CodedPartName, string>; css: string; of: string }[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const { data: products } = useQuery({ queryKey: ['products'], queryFn: (): Promise<StorefrontProduct[]> => api.get('/products').then((r) => r.data.products) });
  const { data: adminCollections } = useQuery({ queryKey: ['collections'], queryFn: (): Promise<AdminCollection[]> => api.get('/collections').then((r) => r.data.collections) });

  const collections = useMemo<StorefrontCollection[]>(
    () =>
      (adminCollections ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        handle: c.handle,
        image: products?.find((p) => p.collections.includes(c.id))?.media[0]?.url,
        productCount: c.productsCount ?? 0,
      })),
    [adminCollections, products],
  );
  const inCollection = useCallback((c: StorefrontCollection | undefined) => (c ? (products ?? []).filter((p) => p.collections.includes(c.id)) : []), [products]);
  const sampleProduct = products?.find((p) => p.handle === sampleHandle) ?? products?.find((p) => p.media.length) ?? products?.[0] ?? null;
  const pageCollection = collections.find((c) => c.handle === sampleCollection) ?? collections.find((c) => inCollection(c).length) ?? collections[0];

  const latest = useRef({ theme, view, mode, sampleProduct, pageCollection, products, collections });
  latest.current = { theme, view, mode, sampleProduct, pageCollection, products, collections };

  const tell = useCallback((message: ToFrame) => frame.current?.contentWindow?.postMessage(message, '*'), []);

  /** Shows `page` of the working copy in the frame, filled with the store's products. */
  const draw = useCallback(
    (next: CodedTheme, page: PageName = latest.current.view) => {
      const { mode: m, sampleProduct: product, pageCollection: collection, products: all = [], collections: groups } = latest.current;
      const shown = doc.current.createElement('div');
      for (const name of ['header', page, 'footer'] as const) {
        const part = doc.current.body.querySelector(`[${PART}="${name}"]`);
        if (part) shown.append(part.cloneNode(true));
      }
      const lists: CodedData['lists'] = {};
      for (const { key, limit } of codedNeeds(shown.innerHTML).lists) {
        if (key === 'newest') lists[key] = all.slice(0, limit);
        else if (key === 'sale') lists[key] = onSale(all);
        else if (key === 'related') lists[key] = all.filter((p) => p.id !== product?.id).slice(0, limit);
        else if (key.startsWith('collection:')) lists[key] = inCollection(groups.find((c) => c.handle === key.slice(11).trim())).slice(0, limit);
      }
      lists['this-collection'] = inCollection(collection);
      fillCoded(shown, {
        storeName,
        lists,
        collections: groups,
        product: page === 'product' ? product : null,
        collection: page === 'collection' ? (collection ?? null) : null,
      });
      // What the store fills in is not the theme's to edit.
      shown.querySelectorAll(`[data-zs], [data-zs] *, [data-zs-images] *, [data-zs-buy] *`).forEach((el) => el.removeAttribute(ID));
      const bangla = /^bn/i.test(next.htmlAttrs.lang ?? '');
      shown.querySelectorAll('[data-zs-buy]').forEach((slot) => (slot.innerHTML = sampleBuyBox(page === 'product' ? product : null, bangla, next.buttonColor, next.buttonTextColor)));
      const settings: ImportedPageSettings = { ...next, productId: '', html: '' };
      const sample = { title: '', price: '', image: '', bangla };
      setFrameHtml(frameDocument(settings, shown.innerHTML + next.scripts, sample, m === 'edit', scrollY.current));
      setPicked(null);
    },
    [inCollection, storeName],
  );

  // ------------------------------------------------------- Load and save

  useEffect(() => {
    api
      .get('/themes/coded')
      .then(({ data }) => {
        if (!data.draft) {
          navigate('/storefront/themes/create', { replace: true });
          return;
        }
        const next = data.draft as CodedTheme;
        const changed = !data.publishedAt || (data.updatedAt && new Date(data.updatedAt) > new Date(data.publishedAt));
        setTheme(next);
        setStatus({ published: data.published, active: data.active, changed: !!changed });
        doc.current = openCode(next);
      })
      .catch(() => setFailed(true));
  }, [navigate]);

  // The products arrive on their own; the frame shows them once both are in.
  useEffect(() => {
    if (theme && products && adminCollections) draw(theme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme !== null, products, adminCollections, sampleProduct?.id, pageCollection?.id]);

  const unsaved = useRef<CodedTheme | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    const work = unsaved.current;
    if (!work) return true;
    unsaved.current = null;
    setSaveStatus('saving');
    try {
      await api.put('/themes/coded/draft', { theme: work });
      if (!unsaved.current) setSaveStatus('saved');
      return true;
    } catch (err: any) {
      unsaved.current ??= work;
      setSaveStatus('error');
      if (err?.response?.status === 400) showToast({ message: err.response.data?.message ?? 'Couldn’t save the theme.', tone: 'danger' });
      return false;
    }
  }, []);

  /** Every change goes through here: on screen now, saved a moment later. */
  function change(next: Partial<CodedTheme>) {
    const current = latest.current.theme;
    if (!current) return;
    const work = { ...current, ...next };
    latest.current.theme = work;
    setTheme(work);
    setStatus((s) => s && { ...s, changed: true });
    unsaved.current = work;
    setSaveStatus('unsaved');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1200);
  }
  const changeParts = (more: Partial<CodedTheme> = {}) => change({ parts: partsOf(doc.current), ...more });

  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (unsaved.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', leaving);
    return () => {
      window.removeEventListener('beforeunload', leaving);
      void save();
    };
  }, [save]);

  // -------------------------------------------------------------- Editing

  function remember(of: string) {
    const last = undo.current[undo.current.length - 1];
    const current = latest.current.theme;
    if (!current || (of && last?.of === of)) return;
    undo.current = [...undo.current.slice(1 - MAX_UNDO), { parts: current.parts, css: current.css, of }];
    setCanUndo(true);
  }

  function undoLast() {
    const last = undo.current.pop();
    if (!last || !latest.current.theme) return;
    setCanUndo(undo.current.length > 0);
    change({ parts: last.parts, css: last.css });
    doc.current = openCode(latest.current.theme);
    draw(latest.current.theme);
  }

  const find = (partId: string) => doc.current.querySelector(`[${ID}="${partId}"]`);

  function onFrameMessage(m: FromFrame) {
    if (m.type === 'scroll') scrollY.current = m.y;
    else if (m.type === 'ready') {
      if (showWhenReady.current) tell({ type: 'show', id: showWhenReady.current });
      showWhenReady.current = null;
    } else if (m.type === 'select') setPicked({ id: m.id, kind: m.kind });
    else if (m.type === 'clear' || m.type === 'order') setPicked(null);
    else if (m.type === 'text') {
      const el = find(m.id);
      if (!el || typeof m.html !== 'string') return;
      remember(`text ${m.id}`);
      el.innerHTML = m.html;
      changeParts();
    }
  }
  const onMessage = useRef(onFrameMessage);
  onMessage.current = onFrameMessage;
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (frame.current && e.source === frame.current.contentWindow && e.data?.type) onMessage.current(e.data as FromFrame);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);

  const ATTRS = ['src', 'srcset', 'sizes', 'alt', 'href'];
  function editPart(partId: string, of: string, edit: (el: Element) => void) {
    const el = find(partId);
    if (!el) return;
    remember(of && `${of} ${partId}`);
    edit(el);
    tell({ type: 'set', id: partId, attrs: Object.fromEntries(ATTRS.map((name) => [name, el.getAttribute(name)])) });
    changeParts();
  }

  function removePart(partId: string) {
    const el = find(partId);
    if (!el) return;
    if (el.hasAttribute(PART)) {
      showToast({ message: 'This is a whole page of the theme, so it can’t be removed.' });
      return;
    }
    if (el.matches('[data-zs-buy]') || el.querySelector('[data-zs-buy]')) {
      showToast({ message: 'The buy box is inside this part, so it can’t be removed.' });
      return;
    }
    remember('');
    el.remove();
    changeParts();
    draw(latest.current.theme!);
    showToast({ message: 'Removed', onUndo: undoLast });
  }

  /** Which products a list shows, and how many. Redrawn, since the store fills it. */
  function editList(list: Element, key: string, limit: string) {
    remember('');
    list.setAttribute('data-zs-products', key);
    if (limit) list.setAttribute('data-zs-limit', limit);
    else list.removeAttribute('data-zs-limit');
    changeParts();
    draw(latest.current.theme!);
  }

  function showPage(page: PageName) {
    setView(page);
    scrollY.current = 0;
    if (latest.current.theme) draw(latest.current.theme, page);
  }

  // ------------------------------------------------------------ Pictures

  function putPicture(picture: PagePicture, url: string, css: string): string {
    const el = picture.id ? find(picture.id) : null;
    if (picture.where === 'img' && el) setPicture(el, url);
    else if (picture.where === 'style' && el) el.setAttribute('style', swapCssPicture(el.getAttribute('style') ?? '', picture.url, url));
    else if (picture.where === 'css') return swapCssPicture(css, picture.url, url);
    return css;
  }

  function replacePicture(picture: PagePicture, url: string) {
    if (picture.where === 'img' && picture.id) {
      editPart(picture.id, '', (el) => setPicture(el, url));
      return;
    }
    remember('');
    const css = putPicture(picture, url, latest.current.theme!.css);
    changeParts({ css });
    draw(latest.current.theme!);
  }

  function showPicture(picture: PagePicture) {
    if (!picture.id) return;
    const page = find(picture.id)?.closest(`[${PART}]`)?.getAttribute(PART);
    if (page === 'home' || page === 'product' || page === 'collection') {
      if (page !== latest.current.view) {
        showWhenReady.current = picture.id;
        showPage(page);
        return;
      }
    }
    tell({ type: 'show', id: picture.id });
  }

  async function addMissing(files: File[]) {
    const gaps = pictures.filter((p) => p.missing);
    const plan: [PagePicture, File][] = [];
    const left = [...files];
    for (const gap of gaps) {
      const i = left.findIndex((f) => pictureStem(f.name) === pictureStem(gap.url));
      if (i >= 0) plan.push([gap, left.splice(i, 1)[0]]);
    }
    const byName = plan.length;
    for (const gap of gaps) {
      if (!left.length) break;
      if (!plan.some(([g]) => g === gap)) plan.push([gap, left.shift()!]);
    }
    if (!plan.length) return;

    const done: [PagePicture, string][] = [];
    let failedUploads = 0;
    for (const [gap, file] of plan) {
      setAdding({ done: done.length + failedUploads, total: plan.length });
      try {
        done.push([gap, (await uploadFile(file)).url]);
      } catch {
        failedUploads += 1;
      }
    }
    setAdding(null);
    if (done.length) {
      remember('');
      let css = latest.current.theme!.css;
      for (const [gap, url] of done) css = putPicture(gap, url, css);
      changeParts({ css });
      draw(latest.current.theme!);
    }
    const inOrder = done.length - Math.min(byName, done.length);
    const parts = [
      `${done.length} ${done.length === 1 ? 'picture' : 'pictures'} added`,
      inOrder ? `${inOrder} placed from the top, so check ${inOrder === 1 ? 'it' : 'them'}` : '',
      failedUploads ? `${failedUploads} couldn’t upload` : '',
      left.length ? `${left.length} more than the theme needs, left out` : '',
    ].filter(Boolean);
    showToast({ message: `${parts.join('. ')}.`, tone: failedUploads ? 'danger' : undefined, onUndo: done.length ? undoLast : undefined });
  }

  async function replaceCode(next: ImportedTheme) {
    remember('');
    scrollY.current = 0;
    change(next.theme);
    doc.current = openCode(next.theme);
    draw(next.theme);
    setFixes(next.fixes);
    setReplacing(false);
    showToast({ message: 'New code is in. Publish to show it to shoppers.' });
  }

  // ------------------------------------------------------------- Publish

  async function publish() {
    setPublishing(true);
    try {
      if (!(await save())) throw new Error();
      await api.post('/themes/coded/publish');
      setStatus({ published: true, active: true, changed: false });
      void queryClient.invalidateQueries({ queryKey: codedThemeQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: ['active-theme'] });
      showToast({ message: 'Your theme is live' });
    } catch {
      showToast({ message: 'Couldn’t publish. Check your connection and try again.', tone: 'danger' });
    } finally {
      setPublishing(false);
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const checks = useMemo(() => (theme ? checkTheme(theme, doc.current.body) : []), [theme?.parts, theme?.scripts, frameHtml]);
  const pictures = useMemo(
    () =>
      pagePictures(doc.current.body, theme?.css ?? '', ID).filter((p) => {
        const el = p.id ? find(p.id) : null;
        return !(p.where === 'img' && el && isBoundPicture(el));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme?.parts, theme?.css, frameHtml],
  );

  if (failed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-medium text-ink">We couldn’t open your theme.</p>
        <Button onClick={() => navigate('/storefront/themes')}>Back to themes</Button>
      </div>
    );
  }
  if (!theme || !status) {
    return (
      <div className="p-6">
        <PageLoading />
      </div>
    );
  }

  const statusLabel = { saved: 'Saved', saving: 'Saving', unsaved: 'Saving', error: 'Not saved. Check your connection.' }[saveStatus];
  const part = picked ? find(picked.id) : null;
  const link = part?.closest(`a[${ID}]`) ?? null;
  const list = part?.closest('[data-zs-products]') ?? null;
  const badge = status.active ? (status.changed ? ['Live, with unpublished changes', 'warning'] : ['Live', 'success']) : status.published ? ['Not in use', 'neutral'] : ['Draft', 'neutral'];

  return (
    <div className="flex h-screen flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-4 py-2.5">
        <IconButton aria-label="Back to themes" title="Back to themes" onClick={() => navigate('/storefront/themes')}>
          <ArrowLeft size={16} />
        </IconButton>
        <span className="text-sm font-semibold text-ink">Your theme</span>
        <Badge dot tone={badge[1] as 'success' | 'warning' | 'neutral'}>
          {badge[0]}
        </Badge>
        <span role="status" className={clsx('text-xs', saveStatus === 'error' ? 'text-danger' : 'text-ink-tertiary')}>
          {statusLabel}
        </span>

        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <Tabs label="Page" value={view} onChange={showPage} options={PAGES} />
          <Tabs
            label="Preview mode"
            value={mode}
            onChange={(next) => {
              setMode(next);
              tell({ type: 'mode', edit: next === 'edit' });
            }}
            options={[
              { value: 'edit', label: 'Edit', title: 'Click text or a picture to change it' },
              { value: 'try', label: 'Try it', title: 'Use the page like a shopper' },
            ]}
          />
          <div className="hidden items-center rounded-md border border-border p-0.5 md:flex">
            {([['desktop', Monitor, 'Computer'], ['tablet', Tablet, 'Tablet'], ['mobile', Smartphone, 'Phone']] as const).map(([value, Icon, label]) => (
              <IconButton key={value} aria-label={label} title={label} aria-pressed={device === value} onClick={() => setDevice(value)} className={device === value ? 'bg-surface-selected text-ink' : ''}>
                <Icon size={15} />
              </IconButton>
            ))}
          </div>
          <IconButton aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undoLast}>
            <Undo2 size={15} />
          </IconButton>
          {status.active ? (
            <Button onClick={() => window.open(buildStorefrontUrl(storeSlug, '/'), '_blank')}>
              <ExternalLink size={14} aria-hidden />
              View store
            </Button>
          ) : null}
          <Button variant="primary" disabled={publishing || (status.active && !status.changed && saveStatus === 'saved')} onClick={() => void publish()}>
            {publishing ? 'Publishing' : status.active ? 'Publish' : 'Publish and use'}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-[45vh] flex-1 overflow-auto bg-surface-secondary lg:min-h-0">
          <iframe
            ref={frame}
            title="Theme preview"
            srcDoc={frameHtml}
            // No allow-same-origin: the theme's scripts must not reach the admin.
            sandbox="allow-scripts"
            className="zs-canvas mx-auto block h-full border-0"
            style={{ width: WIDTHS[device], maxWidth: device === 'desktop' ? '100%' : undefined }}
          />
        </div>

        <aside className="flex min-h-0 w-full flex-1 flex-col border-t border-border bg-surface lg:w-[320px] lg:flex-none lg:border-l lg:border-t-0">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
            {part && picked ? (
              <section>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">{picked.kind === 'image' ? 'Picture' : picked.kind === 'text' ? 'Text' : 'Part of the page'}</h3>
                  <Button size="sm" variant="ghost" onClick={() => tell({ type: 'deselect' })}>
                    Done
                  </Button>
                </div>
                <div className="space-y-3">
                  {picked.kind === 'text' ? <p className="text-sm text-ink-secondary">Type in the page to change it.</p> : null}
                  {picked.kind === 'image' ? (
                    <>
                      <ImageField
                        key={picked.id}
                        label="Picture"
                        value={part.getAttribute('src') ?? ''}
                        onChange={(url) => (url ? editPart(picked.id, '', (el) => setPicture(el, url)) : removePart(picked.id))}
                      />
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-ink-secondary">Describe it for Google and blind shoppers</span>
                        <Input value={part.getAttribute('alt') ?? ''} onChange={(e) => editPart(picked.id, 'alt', (el) => el.setAttribute('alt', e.target.value))} />
                      </label>
                    </>
                  ) : null}
                  {list ? <ListSettings list={list} collections={collections} page={view} onChange={(key, limit) => editList(list, key, limit)} /> : null}
                  {link && !link.hasAttribute('data-zs') ? (
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-ink-secondary">Link (/ is the homepage, /collections/… a collection)</span>
                      <Input value={link.getAttribute('href') ?? ''} onChange={(e) => editPart(link.getAttribute(ID)!, 'href', (el) => el.setAttribute('href', e.target.value))} />
                    </label>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => tell({ type: 'wider' })}>
                      Select what’s around it
                    </Button>
                    {part.hasAttribute(PART) ? null : (
                      <Button size="sm" variant="danger" onClick={() => removePart(picked.id)}>
                        <Trash2 size={14} aria-hidden />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </section>
            ) : (
              <div className="space-y-2 text-sm text-ink-secondary">
                <p className="flex items-start gap-2">
                  <MousePointer2 size={15} className="mt-0.5 shrink-0" aria-hidden />
                  Click any text or picture to change it.
                </p>
                <p>Product names, prices and pictures come from your products, so change those on the Products page.</p>
              </div>
            )}

            {products && !products.length ? <p className="text-sm text-warning">Add products to see them in your theme.</p> : null}

            {view === 'product' && products?.length ? (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Preview with</span>
                <Select value={sampleProduct?.handle ?? ''} onChange={(e) => setSampleHandle(e.target.value)} className="w-full">
                  {products.map((p) => (
                    <option key={p.id} value={p.handle}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </label>
            ) : null}
            {view === 'collection' && collections.length ? (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Preview with</span>
                <Select value={pageCollection?.handle ?? ''} onChange={(e) => setSampleCollection(e.target.value)} className="w-full">
                  {collections.map((c) => (
                    <option key={c.id} value={c.handle}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </label>
            ) : null}

            {checks.length || fixes.length ? (
              <section>
                <h3 className="mb-2 text-sm font-semibold text-ink">Checks</h3>
                <ul className="space-y-2 text-sm">
                  {checks.map((c) => (
                    <li key={c.text} className="text-warning">
                      {c.text}
                    </li>
                  ))}
                  {fixes.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-ink-secondary">
                      <Check size={15} className="mt-0.5 shrink-0 text-success" aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                {checks.length ? (
                  <Button size="sm" className="mt-3" onClick={() => void copyText(`Please change these things in the theme and give me the complete HTML file again:\n${checks.map((c) => `- ${c.ask}`).join('\n')}`, 'Copied. Paste it to the AI that made the theme.')}>
                    <Copy size={14} aria-hidden />
                    Copy fixes for AI
                  </Button>
                ) : null}
              </section>
            ) : null}

            <PicturesPanel pictures={pictures} adding={adding} onShow={showPicture} onReplace={replacePicture} onAddMissing={(files) => void addMissing(files)} />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">Buy box</h3>
              {([['buttonColor', 'Button color'], ['buttonTextColor', 'Button text color']] as const).map(([key, label]) => (
                <ColorField
                  key={key}
                  label={label}
                  value={theme[key]}
                  onChange={(value) => {
                    change({ [key]: value });
                    draw(latest.current.theme!);
                  }}
                />
              ))}
            </section>

            <section>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <Code2 size={15} aria-hidden />
                Code
              </h3>
              <p className="mb-3 text-sm text-ink-secondary">For bigger changes, copy the code back to Claude or Gemini, ask for the change, and bring the new code here.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setReplacing(true)}>
                  <FileCode size={14} aria-hidden />
                  Replace code
                </Button>
                <Button size="sm" onClick={() => void copyText(themeFile(theme, storeName), 'Code copied')}>
                  <Copy size={14} aria-hidden />
                  Copy code
                </Button>
              </div>
            </section>
          </div>
        </aside>
      </div>

      {replacing ? (
        <Modal title="Replace the code" description="Shoppers keep seeing the published theme until you press Publish." size="md" onClose={() => setReplacing(false)}>
          <CodeInput<ImportedTheme> action="Replace code" parse={importTheme} saving="Saving the theme" onImport={replaceCode} />
        </Modal>
      ) : null}
    </div>
  );
}

const LIST_LIMITS = ['4', '6', '8', '12', '16', '24'];

function ListSettings({ list, collections, page, onChange }: { list: Element; collections: StorefrontCollection[]; page: PageName; onChange: (key: string, limit: string) => void }) {
  const key = (list.getAttribute('data-zs-products') ?? '').trim() || 'newest';
  const limit = list.getAttribute('data-zs-limit') ?? '';
  const options = [
    { value: 'newest', label: 'Newest products' },
    { value: 'sale', label: 'Products on sale' },
    ...collections.map((c) => ({ value: `collection:${c.handle}`, label: c.name })),
    ...(page === 'product' ? [{ value: 'related', label: 'Other products' }] : []),
    ...(page === 'collection' ? [{ value: 'this-collection', label: 'This collection' }] : []),
  ];
  if (!options.some((o) => o.value === key)) options.push({ value: key, label: key });
  return (
    <div className="grid grid-cols-[1fr_auto] gap-2">
      <label className="block min-w-0">
        <span className="mb-1 block text-xs font-medium text-ink-secondary">Products shown here</span>
        <Select value={key} onChange={(e) => onChange(e.target.value, limit)} className="w-full">
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-secondary">How many</span>
        <Select value={limit} onChange={(e) => onChange(key, e.target.value)}>
          {key === 'this-collection' ? <option value="">All</option> : null}
          {[...new Set([...LIST_LIMITS, ...(limit ? [limit] : [])])].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
}
