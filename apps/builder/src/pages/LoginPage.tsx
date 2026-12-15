import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Input, PasswordInput } from '@/components/ui';
import AuthLayout, { AUTH_FIELD, Field } from './auth/AuthLayout';
import SpeedStage from './auth/SpeedStage';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      const returnTo = searchParams.get('returnTo');
      // "//other-site" is an address elsewhere, not a path here.
      navigate(returnTo && /^\/(?![/\\])/.test(returnTo) ? returnTo : '/home');
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'We couldn’t log you in. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to run your store."
      error={error}
      submitLabel={submitting ? 'Logging in' : 'Log in'}
      submitting={submitting}
      onSubmit={handleSubmit}
      stage={<SpeedStage />}
      footer={
        <>
          New to zetsite?{' '}
          <Link to="/signup" className="font-medium text-link hover:text-link-hover">
            Create a store
          </Link>
        </>
      }
    >
      <Field id="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={AUTH_FIELD} />
      </Field>
      <Field id="password" label="Password">
        <PasswordInput id="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={AUTH_FIELD} />
      </Field>
    </AuthLayout>
  );
}
