import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, ImagePlus, X } from 'lucide-react';
import MediaPicker from '@/components/media/MediaPicker';
import { Button, Card, IconButton, Input, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { LANGUAGES, type PageLanguage, type PagePictureNote, type PromptProduct } from './prompt';
import { buildThemePrompt, type PromptCollection } from './themePrompt';
import { importTheme, type ImportedTheme } from './themeParse';
import CodeInput, { copyText } from './CodeInput';
import { codedThemeQuery } from './codedTheme';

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

export default function ImportThemePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: (): Promise<PromptProduct[]> => api.get('/products').then((r) => r.data.products) });
  const { data: collections } = useQuery({ queryKey: ['collections'], queryFn: (): Promise<PromptCollection[]> => api.get('/collections').then((r) => r.data.collections) });
  const { data: coded } = useQuery(codedThemeQuery);
  const [language, setLanguage] = useState<PageLanguage>('Bangla');
  const [wishes, setWishes] = useState('');
  const [extra, setExtra] = useState<PagePictureNote[]>([]);
  const [picking, setPicking] = useState(false);

  async function create({ theme, fixes }: ImportedTheme) {
    await api.put('/themes/coded/draft', { theme });
    await queryClient.invalidateQueries({ queryKey: ['coded-theme'] });
    navigate('/storefront/theme-code', { state: { fixes }, replace: true });
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Create a theme with AI</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Have Claude or Gemini design your whole store: header, homepage, product page, collection page and footer. Your products, prices, cart and checkout fill in by themselves.
        </p>
      </div>

      {coded?.draft ? (
        <p className="mb-3.5 rounded-md bg-warning-subtle px-4 py-3 text-sm text-warning">
          You already have a theme made with AI. Importing new code replaces it.{' '}
          <Link to="/storefront/theme-code" className="font-medium underline">
            Edit the current one
          </Link>
        </p>
      ) : null}

      <Step n={1} title="Copy the prompt">
        {products && !products.length ? (
          <p className="mb-3 text-sm text-ink-secondary">
            Tip: the AI designs better with a few products to look at.{' '}
            <Link to="/products/new" className="font-medium text-link hover:text-link-hover">
              Add a product
            </Link>
          </p>
        ) : null}
        <label className="block max-w-xs">
          <span className="mb-1.5 block text-sm text-ink-secondary">Store language</span>
          <Select value={language} onChange={(e) => setLanguage(e.target.value as PageLanguage)} className="w-full">
            {LANGUAGES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
        </label>
        <label className="mt-3 block">
          <span className="mb-1.5 block text-sm text-ink-secondary">What should your store look like? (optional)</span>
          <Textarea
            rows={3}
            value={wishes}
            onChange={(e) => setWishes(e.target.value)}
            placeholder="Warm and friendly, cream and dark brown. A big banner for the winter collection, then categories, new arrivals and a sale section."
          />
        </label>
        <div className="mt-4">
          <span className="block text-sm text-ink-secondary">Your logo, banners and other pictures (optional)</span>
          <p className="mt-0.5 text-xs text-ink-tertiary">The AI gets their links, so they show in the theme without any fixing. Your product pictures are added for you.</p>
          {extra.length ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {extra.map((m, i) => (
                <li key={m.url} className="flex items-center gap-2.5 rounded-md border border-border p-2">
                  <img src={m.url} alt="" className="h-12 w-12 shrink-0 rounded bg-photo object-cover" />
                  <Input
                    value={m.note}
                    onChange={(e) => setExtra((all) => all.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                    placeholder="What it's for, like Logo"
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
            disabled={!products || !collections}
            onClick={() =>
              products &&
              collections &&
              void copyText(
                buildThemePrompt({ storeName: user?.store?.name ?? 'My store', language, wishes, origin: window.location.origin, products, collections, extra }),
                'Prompt copied. Paste it into Claude or Gemini.',
              )
            }
          >
            <Copy size={15} aria-hidden />
            Copy prompt for AI
          </Button>
        </div>
      </Step>

      <Step n={2} title="Make the theme with AI">
        <p className="max-w-xl text-sm text-ink-secondary">
          Paste the prompt, then ask for changes until you like it. Products show as empty cards there; here they fill in with yours. When it’s ready, copy the code or download the HTML file.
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
        <CodeInput<ImportedTheme> action="Import theme" parse={importTheme} saving="Saving the theme" onImport={create} />
        <p className="mt-3 text-xs text-ink-tertiary">Shoppers don’t see it until you publish it.</p>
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
