import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Logo from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';
import { Button, Input } from '@/components/ui';
import SubdomainField, { toSubdomain, type SubdomainStatus } from '@/components/SubdomainField';

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [storeName, setStoreName] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [subdomainEdited, setSubdomainEdited] = useState(false);
  const [subdomainStatus, setSubdomainStatus] = useState<SubdomainStatus>('idle');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signup(email, password, storeName, subdomain.replace(/-+$/, '') || undefined);
      navigate('/home');
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Sign up failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas bg-[radial-gradient(60%_50%_at_50%_110%,rgb(var(--accent-rgb)_/_0.14),transparent)] px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-xl border border-border bg-surface p-7"
      >
        <div className="mb-7">
          <Logo />
        </div>
        <h1 className="mb-6 text-xl font-semibold text-ink">Create your ZetSite account</h1>

        {error && (
          <div className="mb-4 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <label className="mb-1 block text-sm font-medium text-ink-secondary">Store name</label>
        <Input
          type="text"
          required
          minLength={2}
          value={storeName}
          onChange={(e) => {
            setStoreName(e.target.value);
            if (!subdomainEdited) setSubdomain(toSubdomain(e.target.value).replace(/-+$/, ''));
          }}
          placeholder="My Store"
          className="mb-4"
        />

        <label htmlFor="store-address" className="mb-1 block text-sm font-medium text-ink-secondary">
          Store address
        </label>
        <SubdomainField
          id="store-address"
          value={subdomain}
          onChange={(v) => {
            setSubdomain(v);
            setSubdomainEdited(true);
          }}
          onStatus={setSubdomainStatus}
        />
        <p className="mb-4 mt-1.5 text-xs text-ink-tertiary">Your free store address. You can connect your own domain later.</p>

        <label className="mb-1 block text-sm font-medium text-ink-secondary">Email</label>
        <Input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mb-4"
        />

        <label className="mb-1 block text-sm font-medium text-ink-secondary">Password</label>
        <Input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-6"
        />

        <Button type="submit" variant="primary" disabled={submitting || subdomainStatus === 'unavailable' || subdomainStatus === 'checking'} className="w-full">
          {submitting ? 'Creating account...' : 'Sign up'}
        </Button>

        <p className="mt-4 text-center text-sm text-ink-secondary">
          Already have an account?{' '}
          <Link to="/login" className="text-link hover:text-link-hover">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}
