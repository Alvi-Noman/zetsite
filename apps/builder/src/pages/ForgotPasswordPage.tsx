import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '@/lib/api';
import { Input } from '@/components/ui';
import AuthLayout, { AUTH_FIELD, AuthError, AuthForm, AuthSubmit, AuthTitle, Field } from './auth/AuthLayout';

export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState<string>(location.state?.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSentTo(email.trim());
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'We couldn’t send the email. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout prompt="Remembered it?" to="/login" action="Log in">
      {sentTo ? (
        <div className="max-w-[520px]">
          <AuthTitle
            sub={
              <>
                If <span className="break-words text-ink">{sentTo}</span> has a zetsite store, a link to choose a new password is on its way. It works for one
                hour.
              </>
            }
          >
            Check your email
          </AuthTitle>
          <p className="text-center text-[15px] text-ink-secondary">
            Nothing after a few minutes? Look in spam, or{' '}
            <button type="button" onClick={() => setSentTo(null)} className="font-medium text-link hover:text-link-hover">
              try again
            </button>
            .
          </p>
        </div>
      ) : (
        <>
          <AuthTitle sub="Enter your email and we’ll send you a link to choose a new one.">Forgot your password?</AuthTitle>
          <AuthForm onSubmit={handleSubmit}>
            <Field id="email" label="Email">
              <Input id="email" name="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={AUTH_FIELD} />
            </Field>
            <AuthError>{error}</AuthError>
            <AuthSubmit busy={submitting}>{submitting ? 'Sending' : 'Send link'}</AuthSubmit>
          </AuthForm>
        </>
      )}
    </AuthLayout>
  );
}
