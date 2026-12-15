import { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { Input } from '@/components/ui';

/** The platform root domain the builder is served from (zetsite.com in production). */
export function platformRootDomain(): string {
  const { hostname } = window.location;
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
  if (local) return (import.meta.env.VITE_SITE_ROOT_DOMAIN as string | undefined) || 'zetsite.com';
  return hostname.replace(/^(www|admin|app)\./, '');
}

/** Same rules as the server: lowercase letters, digits and single hyphens. */
export function toSubdomain(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40);
}

export type SubdomainStatus = 'idle' | 'checking' | 'available' | 'unavailable';

/**
 * "https:// [ acme ] .zetsite.com" with a live availability check — the
 * store's default, platform-provided address.
 */
export default function SubdomainField({
  value,
  onChange,
  onStatus,
  current,
  id,
  large = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onStatus?: (status: SubdomainStatus) => void;
  /** The store's existing subdomain — counts as available (no change). */
  current?: string;
  id?: string;
  /** Matches the bigger fields on the signup page. */
  large?: boolean;
}) {
  const [status, setStatus] = useState<SubdomainStatus>('idle');
  const [reason, setReason] = useState('');
  const [suggestion, setSuggestion] = useState('');
  const root = platformRootDomain();

  useEffect(() => {
    const sub = value.replace(/-+$/, '');
    setSuggestion('');
    if (!sub) {
      setStatus('idle');
      setReason('');
      return;
    }
    if (current && sub === current) {
      setStatus('available');
      setReason('');
      return;
    }
    setStatus('checking');
    const t = setTimeout(async () => {
      try {
        const res = await api.get('/auth/subdomains/check', { params: { subdomain: sub } });
        setStatus(res.data.available ? 'available' : 'unavailable');
        setReason(res.data.reason ?? '');
        setSuggestion(res.data.suggestion ?? '');
      } catch {
        setStatus('idle');
      }
    }, 350);
    return () => clearTimeout(t);
  }, [value, current]);

  useEffect(() => onStatus?.(status), [status, onStatus]);

  return (
    <div>
      <div className={clsx('flex items-center rounded-md border bg-canvas transition-colors focus-within:border-link focus-within:shadow-focus', large ? 'border-border-strong' : 'border-border')}>
        <span className={clsx('select-none text-ink-tertiary', large ? 'hidden pl-5 text-[17px] sm:inline' : 'pl-3 text-sm')}>https://</span>
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(toSubdomain(e.target.value))}
          placeholder="your-store"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className={clsx('min-w-0 flex-1 border-0 px-1 focus:shadow-none', large && 'max-sm:pl-5 h-[54px] !text-[17px]')}
        />
        <span className={clsx('select-none pr-2 text-ink-tertiary', large ? 'text-[17px]' : 'text-sm')}>.{root}</span>
        <span className="flex w-7 shrink-0 items-center justify-center pr-2">
          {status === 'checking' ? <Loader2 size={14} className="animate-spin text-ink-tertiary" /> : null}
          {status === 'available' ? <Check size={14} className="text-success" /> : null}
          {status === 'unavailable' ? <X size={14} className="text-danger" /> : null}
        </span>
      </div>
      {status === 'unavailable' ? (
        <p className="mt-1.5 text-xs text-danger">
          {reason}
          {suggestion ? (
            <>
              {' '}
              —{' '}
              <button type="button" onClick={() => onChange(suggestion)} className="font-medium text-link hover:text-link-hover">
                use {suggestion}
              </button>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
