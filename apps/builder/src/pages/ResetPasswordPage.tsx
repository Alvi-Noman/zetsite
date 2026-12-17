import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';
import { useAuth } from '@/context/AuthContext';
import { PasswordInput } from '@/components/ui';
import AuthLayout, { AUTH_FIELD, AuthError, AuthForm, AuthSubmit, AuthTitle, Field } from './auth/AuthLayout';

const MIN_PASSWORD = 8;

/** Opened from the emailed link, whose secret is after the # in the address. */
export default function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(() => window.location.hash.slice(1));
  const [expired, setExpired] = useState(!token);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const longEnough = password.length >= MIN_PASSWORD;

  useEffect(() => {
    if (!token) return;
    api.post('/auth/reset-password/check', { token }).catch((err) => {
      if (err?.response?.data?.expired) setExpired(true);
    });
  }, [token]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(token, password);
      showToast({ message: 'Password changed. Other devices are logged out.' });
      navigate('/home', { replace: true });
    } catch (err: any) {
      if (err?.response?.data?.expired) setExpired(true);
      else setError(err?.response?.data?.message ?? 'We couldn’t change your password. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout prompt="Remembered it?" to="/login" action="Log in">
      {expired ? (
        <>
          <AuthTitle sub="Each link works once, for one hour. Ask for a new one and use the latest email.">This link has expired</AuthTitle>
          <Link to="/forgot-password" className="text-[17px] font-medium text-link hover:text-link-hover">
            Send a new link
          </Link>
        </>
      ) : (
        <>
          <AuthTitle>Choose a new password</AuthTitle>
          <AuthForm onSubmit={handleSubmit}>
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
                autoFocus
                minLength={MIN_PASSWORD}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={AUTH_FIELD}
              />
            </Field>
            <AuthError>{error}</AuthError>
            <AuthSubmit busy={submitting}>{submitting ? 'Saving' : 'Save and log in'}</AuthSubmit>
          </AuthForm>
        </>
      )}
    </AuthLayout>
  );
}
