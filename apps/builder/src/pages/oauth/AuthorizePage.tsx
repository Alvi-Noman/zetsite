import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { Button, Card } from '@/components/ui';

// The OAuth consent screen zetsales redirects a merchant's browser to —
// "https://admin.zetsite.com/oauth/authorize?redirect_uri=...&state=...".
// Approving mints a single-use code (integrationController.ts's `authorize`)
// that zetsales' backend then exchanges server-to-server for a real access
// token, the same shape as Shopify's own OAuth apps.
//
// The same screen serves "Continue with ZetSite" on zetsales' sign-in page
// (purpose 'login'), which also signs the merchant in there. A merchant who
// has already approved zetsales skips the click on later sign-ins, the way
// "Sign in with Google" does.
export default function AuthorizePage() {
  const [searchParams] = useSearchParams();
  const redirectUri = searchParams.get('redirect_uri') ?? '';
  const state = searchParams.get('state') ?? '';

  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'approving'>('loading');
  const [storeName, setStoreName] = useState('');
  const [email, setEmail] = useState('');
  const [purpose, setPurpose] = useState<'connect' | 'login'>('connect');
  const [error, setError] = useState('');
  const autoApproved = useRef(false);

  useEffect(() => {
    if (!redirectUri) {
      setError('Missing redirect_uri.');
      setStatus('error');
      return;
    }
    api
      .get('/auth/integrations/authorize-info', { params: { redirect_uri: redirectUri } })
      .then((res) => {
        setStoreName(res.data.storeName);
        setEmail(res.data.email ?? '');
        setPurpose(res.data.purpose === 'login' ? 'login' : 'connect');
        if (res.data.purpose === 'login' && res.data.alreadyConnected) {
          // Guarded: StrictMode runs this effect twice in development.
          if (!autoApproved.current) {
            autoApproved.current = true;
            void approve();
          }
          return;
        }
        setStatus('ready');
      })
      .catch((err) => {
        setError(err?.response?.data?.message ?? 'Could not validate this request.');
        setStatus('error');
      });
  }, [redirectUri]);

  async function approve() {
    setStatus('approving');
    try {
      const res = await api.post('/auth/integrations/authorize', { redirectUri, state });
      window.location.href = res.data.redirectUrl;
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not complete the connection.');
      setStatus('error');
    }
  }

  function deny() {
    if (redirectUri) {
      const url = new URL(redirectUri);
      url.searchParams.set('error', 'access_denied');
      if (state) url.searchParams.set('state', state);
      window.location.href = url.toString();
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <Card className="w-full max-w-sm p-6 text-center">
        {status === 'loading' && <p className="text-sm text-ink-secondary">Loading…</p>}
        {status === 'approving' && purpose === 'login' && autoApproved.current && (
          <p className="text-sm text-ink-secondary">Signing you in to ZetSales…</p>
        )}

        {status === 'error' && (
          <>
            <p className="text-sm font-medium text-danger">{error}</p>
          </>
        )}

        {(status === 'ready' || (status === 'approving' && !autoApproved.current)) && (
          <>
            {purpose === 'login' ? (
              <>
                <h1 className="text-lg font-semibold text-ink">Continue to ZetSales</h1>
                <p className="mt-2 text-sm text-ink-secondary">
                  Sign in to ZetSales as <span className="font-medium text-ink">{email}</span> and connect{' '}
                  <span className="font-medium text-ink">{storeName}</span>. ZetSales will import your products and
                  orders and keep them in sync automatically.
                </p>
              </>
            ) : (
              <>
                <h1 className="text-lg font-semibold text-ink">Connect ZetSales</h1>
                <p className="mt-2 text-sm text-ink-secondary">
                  ZetSales wants to connect to <span className="font-medium text-ink">{storeName}</span>. This will let
                  ZetSales view and manage your products and orders, and keep them in sync automatically.
                </p>
              </>
            )}
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button variant="secondary" onClick={deny} disabled={status === 'approving'}>
                Cancel
              </Button>
              <Button variant="primary" onClick={approve} disabled={status === 'approving'}>
                {status === 'approving' ? 'Connecting…' : purpose === 'login' ? 'Continue' : 'Approve'}
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
