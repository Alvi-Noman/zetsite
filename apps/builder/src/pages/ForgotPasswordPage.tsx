import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';
import { useAuth } from '@/context/AuthContext';
import { Input, PasswordInput } from '@/components/ui';
import AuthLayout, { AUTH_FIELD, AuthError, AuthForm, AuthSubmit, AuthTitle, Field } from './auth/AuthLayout';

const MIN_PASSWORD = 8;

/** A forgotten password in two steps: the email, then the code we send it with a new password. */
export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState<string>(location.state?.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const longEnough = password.length >= MIN_PASSWORD;
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (!resendIn) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [resendIn, now]);

  async function sendCode(): Promise<boolean> {
    setError(null);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setResendAt(Date.now() + (res.data.resendIn ?? 60) * 1000);
      setNow(Date.now());
      return true;
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'We couldn’t send the code. Check your connection and try again.');
      return false;
    }
  }

  async function handleEmail(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (await sendCode()) {
        setCode('');
        setSentTo(email.trim());
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(email, code, password);
      showToast({ message: 'Password changed. Other devices are logged out.' });
      navigate('/home', { replace: true });
    } catch (err: any) {
      const data = err?.response?.data;
      setError(data?.message ?? 'We couldn’t change your password. Check your connection and try again.');
      if (data?.expired) {
        setResendAt(0);
        setCode('');
      }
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
    <AuthLayout prompt="Remembered it?" to="/login" action="Log in">
      {sentTo ? (
        <>
          <AuthTitle
            sub={
              <>
                If <span className="break-words font-medium text-ink">{sentTo}</span> has a zetsite store, we sent it a 6-digit code.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setSentTo(null);
                    setError(null);
                  }}
                  className="font-medium text-link hover:text-link-hover"
                >
                  Change
                </button>
              </>
            }
          >
            Choose a new password
          </AuthTitle>
          <AuthForm onSubmit={handleReset}>
            <Field
              id="code"
              label="Code"
              hint={
                resendIn ? (
                  `Nothing yet? Look in spam. You can ask for a new code in ${resendIn}s.`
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
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`${AUTH_FIELD} text-center !text-[28px] font-semibold tracking-[0.5em]`}
              />
            </Field>
            <Field
              id="password"
              label="New password"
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
            <AuthSubmit busy={submitting} disabled={code.length !== 6 || !longEnough}>
              {submitting ? 'Saving' : 'Save and log in'}
            </AuthSubmit>
          </AuthForm>
        </>
      ) : (
        <>
          <AuthTitle sub="Enter your email and we’ll send you a code to choose a new one.">Forgot your password?</AuthTitle>
          <AuthForm onSubmit={handleEmail}>
            <Field id="email" label="Email">
              <Input id="email" name="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={AUTH_FIELD} />
            </Field>
            <AuthError>{error}</AuthError>
            <AuthSubmit busy={submitting}>{submitting ? 'Sending' : 'Send code'}</AuthSubmit>
          </AuthForm>
        </>
      )}
    </AuthLayout>
  );
}
