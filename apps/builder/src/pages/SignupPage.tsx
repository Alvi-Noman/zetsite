import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Input, PasswordInput } from '@/components/ui';
import SubdomainField, { platformRootDomain, toSubdomain, type SubdomainStatus } from '@/components/SubdomainField';
import AuthLayout, { AUTH_FIELD, AuthError, AuthForm, AuthSubmit, AuthTitle, Field } from './auth/AuthLayout';

const MIN_PASSWORD = 8;

/** Signup in two steps: the store, then the login. */
export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  // zetsite.com asks for the name first and passes it along.
  const [searchParams] = useSearchParams();
  const [storeName, setStoreName] = useState(() => (searchParams.get('name') ?? '').trim().slice(0, 60));
  const [subdomain, setSubdomain] = useState(() => toSubdomain(storeName).replace(/-+$/, ''));
  const [subdomainEdited, setSubdomainEdited] = useState(false);
  const [subdomainStatus, setSubdomainStatus] = useState<SubdomainStatus>('idle');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The step is a history entry, so the browser's Back button returns to the
  // name. A reload forgets the name, so it starts over too.
  const location = useLocation();
  const named = storeName.trim().length > 0;
  const onLogin = location.state?.step === 'login' && named;

  const address = subdomain.replace(/-+$/, '');
  const longEnough = password.length >= MIN_PASSWORD;

  function handleName(e: FormEvent) {
    e.preventDefault();
    setError(null);
    navigate('/signup', { state: { step: 'login' } });
  }

  async function handleLogin(e: FormEvent) {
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
    <AuthLayout prompt="Already have a store?" to="/login" action="Log in">
      {onLogin ? (
        <>
          <AuthTitle
            sub={
              <>
                <span className="break-words">{address ? `${address}.${platformRootDomain()}` : storeName}</span>{' '}
                <button type="button" onClick={() => navigate(-1)} className="font-medium text-link hover:text-link-hover">
                  Change
                </button>
              </>
            }
          >
            Now, your login
          </AuthTitle>
          <AuthForm onSubmit={handleLogin}>
            <Field id="email" label="Email">
              <Input id="email" name="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={AUTH_FIELD} />
            </Field>
            <Field
              id="password"
              label="Password"
              hint={
                <span className={longEnough ? 'flex items-center gap-1.5 text-success' : 'flex items-center gap-1.5'}>
                  {longEnough ? <Check size={14} /> : null}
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
            <AuthError>{error}</AuthError>
            <AuthSubmit busy={submitting}>{submitting ? 'Creating your store' : 'Create store'}</AuthSubmit>
          </AuthForm>
        </>
      ) : (
        <form onSubmit={handleName} className="flex w-full flex-col items-center">
          <label htmlFor="store-name" className="text-center text-[clamp(19px,2vw,24px)] font-medium tracking-[-0.02em] text-ink-secondary">
            What’s your store called?
          </label>
          <Input
            id="store-name"
            name="organization"
            autoComplete="off"
            required
            autoFocus
            minLength={2}
            value={storeName}
            onChange={(e) => {
              setStoreName(e.target.value);
              if (!subdomainEdited) setSubdomain(toSubdomain(e.target.value).replace(/-+$/, ''));
            }}
            placeholder="Your store"
            // Long names step down in size so the whole name stays in view.
            style={{ fontSize: `max(20px, calc(min(13vw, 120px) * ${Math.min(1, 11 / Math.max(1, storeName.length))}))` }}
            className="mb-6 mt-1 !h-[min(18vw,160px)] max-w-[1200px] !border-0 !bg-transparent !px-0 text-center font-semibold !leading-[1.3] tracking-[-0.05em] caret-accent !shadow-none placeholder:!text-border-strong"
          />
          <div className="w-full max-w-[460px] space-y-6">
            <Field id="store-address" label="Web address" hint="You can connect your own domain later.">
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
            <AuthSubmit disabled={subdomainStatus === 'unavailable' || subdomainStatus === 'checking'}>Continue</AuthSubmit>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
