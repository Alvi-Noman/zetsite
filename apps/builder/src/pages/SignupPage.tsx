import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Input, PasswordInput } from '@/components/ui';
import SubdomainField, { platformRootDomain, toSubdomain, type SubdomainStatus } from '@/components/SubdomainField';
import AuthLayout, { AUTH_FIELD, Field } from './auth/AuthLayout';
import StoreStage from './auth/StoreStage';

const MIN_PASSWORD = 8;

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

  const address = subdomain.replace(/-+$/, '');
  const longEnough = password.length >= MIN_PASSWORD;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signup(email, password, storeName, address || undefined);
      navigate('/home');
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'We couldn’t create your store. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your store"
      subtitle="Pick a name and an address to get started."
      error={error}
      submitLabel={submitting ? 'Creating your store' : 'Create store'}
      submitting={submitting}
      disabled={subdomainStatus === 'unavailable' || subdomainStatus === 'checking'}
      onSubmit={handleSubmit}
      stage={<StoreStage name={storeName} host={`${address || 'your-store'}.${platformRootDomain()}`} ready={subdomainStatus === 'available'} />}
      footer={
        <>
          Already have a store?{' '}
          <Link to="/login" className="font-medium text-link hover:text-link-hover">
            Log in
          </Link>
        </>
      }
    >
      <Field id="store-name" label="Store name">
        <Input
          id="store-name"
          name="organization"
          autoComplete="organization"
          required
          autoFocus
          minLength={2}
          value={storeName}
          onChange={(e) => {
            setStoreName(e.target.value);
            if (!subdomainEdited) setSubdomain(toSubdomain(e.target.value).replace(/-+$/, ''));
          }}
          placeholder="Dhaka Threads"
          className={AUTH_FIELD}
        />
      </Field>
      <Field id="store-address" label="Store address" hint="Free, and you can connect your own domain later.">
        <SubdomainField
          id="store-address"
          large
          value={subdomain}
          onChange={(v) => {
            setSubdomain(v);
            setSubdomainEdited(true);
          }}
          onStatus={setSubdomainStatus}
        />
      </Field>
      <Field id="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={AUTH_FIELD} />
      </Field>
      <Field
        id="password"
        label="Password"
        hint={
          <span className={longEnough ? 'flex items-center gap-1.5 text-success' : 'flex items-center gap-1.5'}>
            {longEnough ? <Check size={13} /> : null}
            At least {MIN_PASSWORD} characters
          </span>
        }
      >
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={AUTH_FIELD}
        />
      </Field>
    </AuthLayout>
  );
}
