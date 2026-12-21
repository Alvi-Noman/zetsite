import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { Input, PasswordInput } from '@/components/ui';
import SubdomainField, { platformRootDomain, toSubdomain, type SubdomainStatus } from '@/components/SubdomainField';
import AuthLayout, { AUTH_FIELD, AuthError, AuthForm, AuthSubmit, AuthTitle, Field } from './auth/AuthLayout';

const MIN_PASSWORD = 8;

/** Signup in three steps: the store, the login, then the code emailed to prove the address. */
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
  const [code, setCode] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The step is a history entry, so the browser's Back button returns to the
  // name. A reload forgets the name, so it starts over too.
  const location = useLocation();
  const named = storeName.trim().length > 0;
  const onCode = location.state?.step === 'code' && named && email.length > 0;
  const onLogin = (location.state?.step === 'login' || location.state?.step === 'code') && named && !onCode;
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (!resendIn) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [resendIn, now]);

  const address = subdomain.replace(/-+$/, '');
  const longEnough = password.length >= MIN_PASSWORD;

  function handleName(e: FormEvent) {
    e.preventDefault();
    setError(null);
    navigate('/signup', { state: { step: 'login' } });
  }

  /** Emails a code; true when one is on its way. */
  async function sendCode(): Promise<boolean> {
    setError(null);
    try {
      const res = await api.post('/auth/signup/code', { email });
      setResendAt(Date.now() + (res.data.resendIn ?? 60) * 1000);
      setNow(Date.now());
      return true;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.resendIn) {
        // A code was sent a moment ago and still works.
        setResendAt(Date.now() + data.resendIn * 1000);
        setNow(Date.now());
        return true;
      }
      setError(data?.message ?? 'We couldn’t send the code. Check your connection and try again.');
      return false;
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (await sendCode()) {
        setCode('');
        navigate('/signup', { state: { step: 'code' } });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function createStore(typed: string) {
    setError(null);
    setSubmitting(true);
    try {
      await signup(email, password, storeName, typed, address || undefined);
      navigate('/home');
    } catch (err: any) {
      const data = err?.response?.data;
      setError(data?.message ?? 'We couldn’t create your store. Check your connection and try again.');
      if (data?.expired) setResendAt(0);
      setCode('');
    } finally {
      setSubmitting(false);
    }
  }

  async function resend() {
    setSubmitting(true);
    try {
      if (await sendCode()) setCode('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout prompt="Already have a store?" to="/login" action="Log in">
      {onCode ? (
        <>
          <AuthTitle
            sub={
              <>
                We sent a 6-digit code to <span className="break-words font-medium text-ink">{email}</span>.{' '}
                <button type="button" onClick={() => navigate(-1)} className="font-medium text-link hover:text-link-hover">
                  Change
                </button>
              </>
            }
          >
            Check your email
          </AuthTitle>
          <AuthForm
            onSubmit={(e) => {
              e.preventDefault();
              void createStore(code);
            }}
          >
            <Field
              id="code"
              label="Code"
              hint={
                resendIn ? (
                  `You can ask for a new code in ${resendIn}s.`
                ) : (
                  <button type="button" disabled={submitting} onClick={() => void resend()} className="font-medium text-link hover:text-link-hover disabled:text-ink-tertiary">
                    Send a new code
                  </button>
                )
              }
            >
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                autoFocus
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  const typed = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setCode(typed);
                  // Pasting or finishing the code creates the store at once.
                  if (typed.length === 6 && !submitting) void createStore(typed);
                }}
                className={`${AUTH_FIELD} text-center !text-[28px] font-semibold tracking-[0.5em]`}
              />
            </Field>
            <AuthError>{error}</AuthError>
            <AuthSubmit busy={submitting} disabled={code.length !== 6}>
              {submitting ? 'Creating your store' : 'Create store'}
            </AuthSubmit>
          </AuthForm>
        </>
      ) : onLogin ? (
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
            <AuthSubmit busy={submitting}>{submitting ? 'Sending your code' : 'Continue'}</AuthSubmit>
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
