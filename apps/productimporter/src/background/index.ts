import { apiPost, ApiError } from '../lib/apiClient.js';
import { getSession } from '../lib/storage.js';
import type { ExtractedDraft } from '../content/extract.js';

interface ImportDraftMessage {
  type: 'zetsite:import-draft';
  draft: ExtractedDraft;
}

function isImportDraftMessage(message: unknown): message is ImportDraftMessage {
  return Boolean(message) && (message as ImportDraftMessage).type === 'zetsite:import-draft';
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!isImportDraftMessage(message)) return undefined;

  (async () => {
    try {
      const session = await getSession();
      if (!session) throw new ApiError('Log in to ZetSite from the extension options page first.');

      const draft = message.draft;
      // Forwarded close to the shape extract.ts produces — the review/publish form
      // (ProductFormPage.tsx on the /products/new?importDraftId=... route) does the mapping onto
      // ZetSite's own product/variant shape (media[], options[]/variants[] with label+available)
      // once the merchant opens the draft, not here.
      const payload = {
        title: draft.title,
        description: draft.description,
        images: draft.images,
        price: draft.price,
        rawPriceText: draft.rawPriceText,
        supplierName: draft.supplierName,
        sourceUrl: draft.sourceUrl,
        confidence: draft.confidence,
        warnings: draft.warnings,
        options: draft.options,
        variants: draft.variants,
      };

      const result = await apiPost<{ success: boolean; id: string }>('/products/imports/draft', payload);
      await chrome.tabs.create({ url: `${session.appBaseUrl}/products/new?importDraftId=${result.id}` });
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: (err as Error).message });
    }
  })();

  return true; // keep the message channel open for the async response above
});
