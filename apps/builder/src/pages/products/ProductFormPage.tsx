import { useEffect, useRef, useState, type FormEvent } from 'react';
import { productSku, variantSku } from '@zetsite/shared/sku';
import { useAuth } from '@/context/AuthContext';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { copyStoreLink } from '@/lib/copyStoreLink';
import { isUncounted } from '@/lib/stock';
import RichTextEditor from '@/components/RichTextEditor';
import MediaDropzone, { type MediaFile } from '@/components/MediaDropzone';
import CollectionsPicker from '@/components/CollectionsPicker';
import VariantsEditor, { type VariantOption, type VariantRow } from '@/components/VariantsEditor';
import { Button, Input, Card, PageLoading } from '@/components/ui';
import DuplicateProductDialog from '@/components/DuplicateProductDialog';
import { Copy, Link2 } from 'lucide-react';

interface InitialVariant {
  label: string;
  values: string[];
  price?: number | null;
  sku?: string;
  available?: number;
  image?: string | null;
}

interface ImportDraft {
  title: string;
  description: string;
  images: string[];
  /** The pictures, copied into this store's own files. */
  media?: MediaFile[];
  price: number | null;
  compareAtPrice?: number | null;
  rawPriceText: string | null;
  supplierName: string | null;
  sourceUrl: string | null;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  options: { name: string; values: string[] }[];
  variants: { optionValues: string[]; image: string | null; price?: number | null; sku?: string }[];
}

/** A new form for each product, so opening a copy doesn't keep the original's state. */
export default function ProductFormRoute() {
  const { id } = useParams();
  return <ProductFormPage key={id ?? 'new'} />;
}

function ProductFormPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [duplicating, setDuplicating] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const importDraftId = searchParams.get('importDraftId');
  const linkDraft = (useLocation().state as { importDraft?: ImportDraft } | null)?.importDraft;
  const isEditing = Boolean(id);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  const [title, setTitle] = useState('');
  const [handle, setHandle] = useState('');
  const [description, setDescription] = useState('');
  const [media, setMedia] = useState<MediaFile[]>([]);
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [sku, setSku] = useState('');
  // Read by newVariantSku, which may run twice before the form re-renders.
  const skuRef = useRef('');
  skuRef.current = sku;
  const store = useAuth().user?.store;
  // Stock of a product without options. Empty means it isn't counted: no limit on orders.
  const [stock, setStock] = useState('');
  const [stockWas, setStockWas] = useState<number | null>(null);
  const [initialOptions, setInitialOptions] = useState<VariantOption[]>([]);
  const [initialVariants, setInitialVariants] = useState<InitialVariant[]>([]);
  const [options, setOptions] = useState<VariantOption[]>([]);
  const [variantRows, setVariantRows] = useState<VariantRow[]>([]);
  const [collections, setCollections] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(isEditing || Boolean(importDraftId) || Boolean(linkDraft));

  useEffect(() => {
    if (!id) return;
    api
      .get(`/products/${id}`)
      .then((res) => {
        const p = res.data.product;
        setTitle(p.title);
        setHandle(p.handle ?? '');
        setDescription(p.description ?? '');
        setMedia(p.media ?? []);
        setCategory(p.category ?? '');
        setPrice(p.price !== undefined && p.price !== null ? String(p.price) : '');
        setCompareAtPrice(p.compareAtPrice !== undefined && p.compareAtPrice !== null ? String(p.compareAtPrice) : '');
        setSku(p.sku ?? '');
        setStock(typeof p.available === 'number' ? String(p.available) : '');
        setStockWas(typeof p.available === 'number' ? p.available : null);
        setCollections(p.collections ?? []);
        setInitialOptions(p.options ?? []);
        setInitialVariants(p.variants ?? []);
      })
      .catch((err) => setError(err?.response?.data?.message ?? 'Failed to load product'))
      .finally(() => setLoading(false));
  }, [id]);

  function fillFrom(d: ImportDraft) {
    setTitle(d.title);
    setDescription(d.description);
    setMedia(d.media ?? d.images.map((url, i) => ({ url, type: 'image', name: `Picture ${i + 1}` })));
    setPrice(d.price != null ? String(d.price) : '');
    setCompareAtPrice(d.compareAtPrice != null ? String(d.compareAtPrice) : '');
    if (d.options.length) {
      setInitialOptions(d.options);
      setInitialVariants(
        d.variants.map((v) => ({
          label: v.optionValues.join(' / '),
          values: v.optionValues,
          price: v.price ?? d.price,
          sku: v.sku,
          available: 0,
          image: v.image,
        })),
      );
    }
    setImportWarnings(d.warnings);
  }

  // From "Import from a website link" (ImportSources.tsx), which hands the draft straight over.
  useEffect(() => {
    if (!linkDraft) return;
    fillFrom(linkDraft);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pre-fills the form from a draft the ZetSite Product Importer browser extension scraped off a
  // live Alibaba product-detail page — single-use, so this only ever fires once per link (opening
  // the same importDraftId URL twice 404s the second time). Only meaningful on the create form;
  // the route has no :id param here, so this never races the edit-mode fetch above.
  useEffect(() => {
    if (!importDraftId) return;
    api
      .get(`/products/imports/draft/${importDraftId}`)
      .then((res) => fillFrom(res.data.draft))
      .catch((err) => setError(err?.response?.data?.message ?? 'This import link has expired or was already used.'))
      .finally(() => {
        setLoading(false);
        const next = new URLSearchParams(searchParams);
        next.delete('importDraftId');
        setSearchParams(next, { replace: true });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importDraftId]);

  /** A SKU for a new variant: the product's SKU, made now if it has none, and a code for each value. */
  function newVariantSku(values: string[], opts: VariantOption[], taken: Set<string>) {
    if (!skuRef.current.trim()) {
      skuRef.current = productSku(title, store?.name);
      setSku(skuRef.current);
    }
    return variantSku(skuRef.current.trim(), values, opts, taken);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (uploading) return;

    if (!title.trim()) {
      setError('Title is required');
      return;
    }

    // The stock each variant had when this form opened, so the server only applies what was changed here.
    const openedWith = new Map(isEditing ? initialVariants.map((v) => [v.values.join('|'), v.available ?? 0]) : []);

    setSubmitting(true);
    try {
      const payload = {
        title,
        description,
        media,
        category,
        price: price === '' ? undefined : Number(price),
        compareAtPrice: compareAtPrice === '' ? undefined : Number(compareAtPrice),
        sku,
        // The count this form opened with goes along, so an order placed meanwhile isn't undone.
        ...(variantRows.length === 0 ? { available: stock === '' ? null : Number(stock), availableWas: stockWas } : {}),
        collections,
        options,
        variants: variantRows.map((v) => {
          const was = openedWith.get(v.values.join('|'));
          return {
            label: v.label,
            values: v.values,
            price: v.price === '' ? undefined : Number(v.price),
            sku: v.sku,
            available: v.available !== '' ? Number(v.available) : isUncounted(was) ? was : 0,
            availableWas: was,
            image: v.image,
          };
        }),
      };

      if (isEditing) {
        await api.patch(`/products/${id}`, payload);
      } else {
        await api.post('/products', payload);
      }
      navigate('/products');
    } catch (err: any) {
      setError(err?.response?.data?.message ?? `Failed to ${isEditing ? 'update' : 'create'} product`);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <PageLoading />;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">{isEditing ? 'Edit product' : 'Add product'}</h2>
        {isEditing && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={!handle} onClick={() => void copyStoreLink(store?.slug, 'products', handle)}>
              <Link2 size={15} aria-hidden />
              Copy link
            </Button>
            <Button type="button" onClick={() => setDuplicating(true)}>
              <Copy size={15} aria-hidden />
              Duplicate
            </Button>
          </div>
        )}
      </div>
      {duplicating && id && (
        <DuplicateProductDialog products={[{ id, title }]} onClose={() => setDuplicating(false)} />
      )}

      {error && (
        <div className="mb-4 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">
          {error}
        </div>
      )}

      {importWarnings.length > 0 && (
        <div className="mb-4 rounded-md border border-border bg-surface-secondary px-3 py-2.5 text-sm text-ink-secondary">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-medium text-ink">Imported. Check these before you save</span>
            <button
              type="button"
              onClick={() => setImportWarnings([])}
              className="text-xs text-ink-tertiary hover:text-ink"
            >
              Dismiss
            </button>
          </div>
          <ul className="list-disc space-y-0.5 pl-4">
            {importWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Card className="p-5">
          <label className="mb-1 block text-sm font-medium text-ink-secondary">Title</label>
          <Input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Short sleeve t-shirt"
            className="mb-4"
          />

          <label className="mb-1 block text-sm font-medium text-ink-secondary">Description</label>
          <RichTextEditor value={description} onChange={setDescription} placeholder="Description" />
        </Card>

        <Card className="p-5">
          <label className="mb-2 block text-sm font-medium text-ink-secondary">Media</label>
          <MediaDropzone value={media} onChange={setMedia} onUploadingChange={setUploading} />
        </Card>

        <Card className="p-5">
          <label className="mb-2 block text-sm font-medium text-ink-secondary">Collections</label>
          <CollectionsPicker value={collections} onChange={setCollections} />
        </Card>

        <Card className="p-5">
          <label className="mb-1 block text-sm font-medium text-ink-secondary">Category</label>
          <Input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Choose a product category"
            className="mb-1"
          />
          <p className="text-xs text-ink-tertiary">
            Determines tax rates and adds metafields to improve search, filters, and cross-channel
            sales
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap gap-6">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-secondary">Price</label>
              <div className="relative w-48">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-tertiary">
                  ৳
                </span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className="pl-6"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-secondary">Compare at price</label>
              <div className="relative w-48">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-tertiary">
                  ৳
                </span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={compareAtPrice}
                  onChange={(e) => setCompareAtPrice(e.target.value)}
                  placeholder="0.00"
                  className="pl-6"
                />
              </div>
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-tertiary">
            Used when this product has no variants below. Set a compare at price higher than the price to show
            it struck through as the original price on landing pages and product pages.
          </p>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-sm font-medium text-ink-secondary">Inventory (Optional)</h3>
          {variantRows.length > 0 ? (
            <p className="text-sm text-ink-secondary">Each variant has its own SKU and stock. Set them under Variants.</p>
          ) : (
            <>
              <label className="mb-1 block text-sm text-ink-secondary">SKU</label>
              <Input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Made for you when you save"
                className="max-w-xs"
              />
            </>
          )}
          {variantRows.length === 0 && (
            <div className="mt-4">
              <label className="mb-1 block text-sm text-ink-secondary">Stock</label>
              <Input
                type="number"
                min="0"
                step="1"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="Not tracked"
                className="w-48"
              />
              <p className="mt-2 text-xs text-ink-tertiary">
                Leave empty to sell without a limit. With a number, the store shows Sold out at 0. Products with
                variants keep stock on each variant below.
              </p>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <VariantsEditor
            initialOptions={initialOptions}
            initialVariants={initialVariants}
            media={media}
            newSku={newVariantSku}
            onChange={(o, v) => {
              setOptions(o);
              setVariantRows(v);
            }}
          />
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => navigate('/products')}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting || uploading}>
            {uploading ? 'Uploading photos' : submitting ? 'Saving...' : isEditing ? 'Save changes' : 'Save product'}
          </Button>
        </div>
      </form>
    </div>
  );
}
