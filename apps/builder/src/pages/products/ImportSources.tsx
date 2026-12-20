import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { api } from '@/lib/api';

/** One product from a link or from the browser extension. Both open the Add product form, filled in. */
export default function ImportSources() {
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function importLink(e: FormEvent) {
    e.preventDefault();
    if (!link.trim() || reading) return;
    setError(null);
    setReading(true);
    try {
      const res = await api.post('/products/imports/link', { url: link.trim() });
      navigate('/products/new', { state: { importDraft: res.data.draft } });
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'We couldn’t read that page. Check your connection and try again.');
      setReading(false);
    }
  }

  return (
    <div className="mb-3.5 grid gap-3.5 lg:grid-cols-2">
      <Card className="p-5">
        <h3 className="text-sm font-medium text-ink">From a website link</h3>
        <p className="mt-1 text-sm text-ink-secondary">
          Paste a product’s link to copy its title, text, pictures and variants. Works with Shopify and WooCommerce stores, and many other shops.
        </p>
        <form onSubmit={importLink} className="mt-4 flex gap-2">
          <Input
            type="text"
            inputMode="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://shop.com/products/blue-shirt"
            aria-label="Product link"
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="primary" disabled={!link.trim() || reading}>
            {reading ? 'Reading page' : 'Import'}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Card>

      <Card className="p-5">
        <h3 className="text-sm font-medium text-ink">From Alibaba</h3>
        <p className="mt-1 text-sm text-ink-secondary">
          Add our extension to Chrome or Edge on your computer. It puts an “Import to ZetSite” button on every Alibaba product.
        </p>
        <a
          href="/zetsite-product-importer.zip"
          download
          className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-border bg-surface-secondary px-4 py-2 text-sm font-medium text-ink hover:bg-surface-selected"
        >
          <Download size={15} aria-hidden />
          Download extension
        </a>
        <details className="mt-3 text-sm text-ink-secondary">
          <summary className="cursor-pointer font-medium text-ink">How to add it</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Unzip the file you downloaded.</li>
            <li>
              Open <span className="font-medium text-ink">chrome://extensions</span> and turn on Developer mode.
            </li>
            <li>Press Load unpacked and choose the unzipped folder.</li>
            <li>Right-click the extension, open Options and log in with your ZetSite account.</li>
          </ol>
        </details>
      </Card>
    </div>
  );
}
