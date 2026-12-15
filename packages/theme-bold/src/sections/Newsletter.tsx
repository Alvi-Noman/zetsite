import { useState } from 'react';
import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { submitStorefrontForm, ALIGN_FIELD, ALIGN_CLASS, successMessageField, type ContentAlign } from '@zetsite/theme-kit';

export interface NewsletterSettings {
  buttonText: string;
  backgroundColor: string;
  textColor?: string;
  align: ContentAlign;
  successMessage: string;
}

export const newsletterSchema: SectionSchema = {
  type: 'newsletter',
  label: 'Email signup',
  allowedBlockTypes: ['heading', 'text'],
  defaultBlocks: [
    { type: 'heading', settings: { text: 'Join our newsletter', size: 'md' } },
    { type: 'text', settings: { content: 'Get updates on new products and sales' } },
  ],
  fields: [
    { key: 'buttonText', type: 'text', label: 'Button text', default: 'Subscribe', tab: 'content' },
    successMessageField('Thanks for subscribing!'),
    { key: 'backgroundColor', type: 'color', label: 'Background color', default: '#000000', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
    ALIGN_FIELD,
  ],
  defaultSettings: { buttonText: 'Subscribe', backgroundColor: '#000000', textColor: '#ffffff', align: 'left', successMessage: 'Thanks for subscribing!' },
};

export function Newsletter({ settings, storeSlug, onFieldChange, renderBlocks }: SectionComponentProps<NewsletterSettings>) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sent'>('idle');
  const align = ALIGN_CLASS[settings.align] ?? ALIGN_CLASS.center;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (onFieldChange) return;
    const ok = await submitStorefrontForm(storeSlug, 'newsletter', { email });
    if (ok) {
      setStatus('sent');
      setEmail('');
    }
  }

  const split = (settings.align ?? 'left') === 'left';
  return (
    <section className="px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: settings.backgroundColor, color: settings.textColor || '#ffffff' }}>
      <div className={`mx-auto flex max-w-7xl gap-10 ${split ? 'flex-col md:flex-row md:items-end md:justify-between' : `flex-col ${align}`}`}>
        <div className="max-w-2xl space-y-4">{renderBlocks?.()}</div>
        {status === 'sent' ? (
          <p className="border-2 border-current px-5 py-4 text-sm font-extrabold uppercase tracking-widest">{settings.successMessage || 'Thanks for subscribing!'}</p>
        ) : (
          <form onSubmit={handleSubmit} className="flex w-full max-w-md flex-col gap-3 sm:flex-row sm:gap-0">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="YOUR EMAIL"
              aria-label="Email address"
              className="min-w-0 flex-1 border-2 border-current bg-transparent px-4 py-4 text-sm font-bold uppercase tracking-widest text-current outline-none placeholder:text-current placeholder:opacity-50 focus:bg-white/5"
            />
            <button type="submit" className="zs-btn bg-[var(--zs-color-accent,#D4FF3F)] px-7 py-4 text-sm font-extrabold uppercase tracking-[0.14em] text-black" style={{ ['--zs-btn-shadow' as string]: 'currentColor' }}>
              {settings.buttonText}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
