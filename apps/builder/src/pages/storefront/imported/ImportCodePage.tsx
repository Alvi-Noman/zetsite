import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink } from 'lucide-react';
import { Button, Card, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { buildPrompt, LANGUAGES, type PageLanguage, type PromptProduct } from './prompt';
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
        <p className="mt-1 text-sm text-ink-secondary">Design a landing page with Claude, then bring it here. Your real order form is added for you.</p>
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
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                disabled={!product}
                onClick={() =>
                  product &&
                  void copyText(
                    buildPrompt({ product, storeName: user?.store?.name ?? 'My store', language, wishes, origin: window.location.origin }),
                    'Prompt copied. Paste it into Claude.',
                  )
                }
              >
                <Copy size={15} aria-hidden />
                Copy prompt for Claude
              </Button>
            </div>
          </>
        )}
      </Step>

      <Step n={2} title="Make the page in Claude">
        <p className="max-w-xl text-sm text-ink-secondary">
          Paste the prompt, then ask for changes until you like it. Your pictures may not show inside Claude, but they will here. When it’s ready, copy the code or download the HTML file.
        </p>
        <a href="https://claude.ai/new" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-link hover:text-link-hover">
          Open Claude
          <ExternalLink size={14} aria-hidden />
        </a>
      </Step>

      <Step n={3} title="Bring the code here">
        <CodeInput action="Import page" disabled={productId ? undefined : 'Choose the product in step 1 first.'} onImport={create} />
      </Step>
    </div>
  );
}
