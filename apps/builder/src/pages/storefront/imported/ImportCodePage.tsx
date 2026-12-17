import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink, ImagePlus, X } from 'lucide-react';
import MediaPicker from '@/components/media/MediaPicker';
import { Button, Card, IconButton, Input, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { buildPrompt, LANGUAGES, type PageLanguage, type PagePictureNote, type PromptProduct } from './prompt';
import CodeInput, { copyText } from './CodeInput';
import type { Imported } from './parse';

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <Card className="mb-3.5 p-5">
      <h3 className="mb-4 flex items-center gap-2.5 text-base font-semibold text-ink">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-selected text-xs">{n}</span>
        {title}
      </h3>
      {children}
    </Card>
  );
}

export default function ImportCodePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: (): Promise<PromptProduct[]> => api.get('/products').then((r) => r.data.products) });
  const [productId, setProductId] = useState('');
  const [language, setLanguage] = useState<PageLanguage>('Bangla');
  const [wishes, setWishes] = useState('');
  const [extra, setExtra] = useState<PagePictureNote[]>([]);
  const [picking, setPicking] = useState(false);
  const product = products?.find((p) => p.id === productId);

  async function create(page: Imported) {
    const title = page.title || product?.title || 'Imported page';
    const settings = { ...page.code, productId: product?.handle ?? '', buttonColor: '', buttonTextColor: '' };
    const { data } = await api.post('/landing-pages', { title: title.slice(0, 120), productId, sections: [{ type: 'importedPage', settings }] });
    const seo = { metaTitle: page.title, metaDescription: page.description, ogImage: product?.media?.[0]?.url ?? '', canonicalUrl: '', noindex: false };
    // The page exists from here on; a missing share preview can be filled in later.
    await api.put(`/landing-pages/${data.id}/draft`, { sections: [{ type: 'importedPage', settings }], seo }).catch(() => {});
    navigate(`/storefront/code-editor?id=${data.id}`, { state: { fixes: page.fixes }, replace: true });
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Import a page from code</h2>
        <p className="mt-1 text-sm text-ink-secondary">Have Claude or Gemini design the selling part of the page, then bring it here. Your checkout is added at the end.</p>
      </div>

      <Step n={1} title="Choose the product and copy the prompt">
        {products && !products.length ? (
          <p className="text-sm text-ink-secondary">
            The page needs a product to sell.{' '}
            <Link to="/products/new" className="font-medium text-link hover:text-link-hover">
              Add your first product
            </Link>
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0">
                <span className="mb-1.5 block text-sm text-ink-secondary">Product</span>
                <Select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full">
                  <option value="">Choose a product</option>
                  {products?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block min-w-0">
                <span className="mb-1.5 block text-sm text-ink-secondary">Page language</span>
                <Select value={language} onChange={(e) => setLanguage(e.target.value as PageLanguage)} className="w-full">
                  {LANGUAGES.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </Select>
              </label>
            </div>
            <label className="mt-3 block">
              <span className="mb-1.5 block text-sm text-ink-secondary">What should the page be like? (optional)</span>
              <Textarea rows={3} value={wishes} onChange={(e) => setWishes(e.target.value)} placeholder="Dark and premium, for men aged 25 to 40. Focus on free delivery and checking the product before paying." />
            </label>
            <div className="mt-4">
              <span className="block text-sm text-ink-secondary">Your own pictures for this page (optional)</span>
              <p className="mt-0.5 text-xs text-ink-tertiary">Add them from your computer or your files. The AI gets their links, so they show on the page without any fixing.</p>
              {extra.length ? (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {extra.map((m, i) => (
                    <li key={m.url} className="flex items-center gap-2.5 rounded-md border border-border p-2">
                      <img src={m.url} alt="" className="h-12 w-12 shrink-0 rounded bg-photo object-cover" />
                      <Input
                        value={m.note}
                        onChange={(e) => setExtra((all) => all.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                        placeholder="What it's for (optional)"
                        aria-label={`What picture ${i + 1} is for`}
                        className="min-w-0 flex-1"
                      />
                      <IconButton aria-label="Remove picture" title="Remove picture" onClick={() => setExtra((all) => all.filter((_, j) => j !== i))}>
                        <X size={15} />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button size="sm" className="mt-3" onClick={() => setPicking(true)}>
                <ImagePlus size={14} aria-hidden />
                Add pictures
              </Button>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                disabled={!product}
                onClick={() =>
                  product &&
                  void copyText(
                    buildPrompt({ product, storeName: user?.store?.name ?? 'My store', language, wishes, origin: window.location.origin, extra }),
                    'Prompt copied. Paste it into Claude or Gemini.',
                  )
                }
              >
                <Copy size={15} aria-hidden />
                Copy prompt for AI
              </Button>
            </div>
          </>
        )}
      </Step>

      <Step n={2} title="Make the page with AI">
        <p className="max-w-xl text-sm text-ink-secondary">
          Paste the prompt, then ask for changes until you like it. Your pictures may not show there, but they will here. When it’s ready, copy the code or download the HTML file.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          <a href="https://claude.ai/new" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:text-link-hover">
            Open Claude
            <ExternalLink size={14} aria-hidden />
          </a>
          <a href="https://gemini.google.com/app" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:text-link-hover">
            Open Gemini
            <ExternalLink size={14} aria-hidden />
          </a>
        </div>
      </Step>

      <Step n={3} title="Bring the code here">
        <CodeInput action="Import page" disabled={productId ? undefined : 'Choose the product in step 1 first.'} onImport={create} />
      </Step>
      {picking ? (
        <MediaPicker
          imagesOnly
          multiple
          onChoose={(items) => setExtra((all) => [...all, ...items.filter((m) => !all.some((x) => x.url === m.url)).map((m) => ({ url: m.url, note: '' }))])}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </div>
  );
}
