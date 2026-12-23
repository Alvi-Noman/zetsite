import { buildStorefrontUrl } from './storefrontLink';
import { showToast } from './toast';

/** Copies a product's or collection's public address, e.g. to use as an ad's destination. */
export async function copyStoreLink(storeSlug: string | undefined, kind: 'products' | 'collections', handle: string | undefined) {
  try {
    if (!storeSlug || !handle) throw new Error('No link');
    await navigator.clipboard.writeText(buildStorefrontUrl(storeSlug, `/${kind}/${encodeURIComponent(handle)}`));
    showToast({ message: kind === 'products' ? 'Product link copied' : 'Collection link copied' });
  } catch {
    showToast({ message: 'Couldn’t copy the link.', tone: 'danger' });
  }
}
