import { Navigate, useLocation } from 'react-router-dom';
import Logo from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div role="status" aria-label="Loading" className="page-loading flex min-h-screen items-center justify-center">
        <Logo />
      </div>
    );
  }

  if (!user) {
    // Preserve where they were headed (e.g. the OAuth consent screen's query
    // params) so LoginPage can send them back there instead of always /home.
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?returnTo=${returnTo}`} replace />;
  }

  return <>{children}</>;
}
