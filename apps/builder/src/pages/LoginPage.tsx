import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Input, PasswordInput } from '@/components/ui';
import AuthLayout, { AUTH_FIELD, AuthError, AuthForm, AuthSubmit, AuthTitle, Field } from './auth/AuthLayout';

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
    <AuthLayout prompt="New to zetsite?" to="/signup" action="Create a store">
      <AuthTitle>Welcome back</AuthTitle>
      <AuthForm onSubmit={handleSubmit}>
        <Field id="email" label="Email">
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={AUTH_FIELD} />
        </Field>
        <Field
          id="password"
          label="Password"
          aside={
            <Link to="/forgot-password" state={{ email }} className="font-medium text-link hover:text-link-hover">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput id="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={AUTH_FIELD} />
        </Field>
        <AuthError>{error}</AuthError>
        <AuthSubmit busy={submitting}>{submitting ? 'Logging in' : 'Log in'}</AuthSubmit>
      </AuthForm>
    </AuthLayout>
  );
}
