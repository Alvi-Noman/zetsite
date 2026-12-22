import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import AdminLayout from '@/components/AdminLayout';
import PageErrorBoundary from '@/components/PageErrorBoundary';
import UpdateNotice from '@/components/UpdateNotice';
import PageLoading from '@/components/ui/PageLoading';
import LoginPage from '@/pages/LoginPage';
import PlaceholderPage from '@/pages/PlaceholderPage';

// Each page is its own download, so signing in doesn't wait for the theme
// editor. The rest arrive while the browser is idle, ready before they're clicked.
const RELOADED_KEY = 'zetsite.reloaded';
const loaders: (() => Promise<unknown>)[] = [];
function page<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  loaders.push(load);
  return lazy(() =>
    load().then(
      (module) => {
        sessionStorage.removeItem(RELOADED_KEY);
        return module;
      },
      (error) => {
        // A new version was released and this tab's files are gone: get the new
        // one. Only once, so a real fault still shows as an error.
        if (sessionStorage.getItem(RELOADED_KEY)) throw error;
        sessionStorage.setItem(RELOADED_KEY, '1');
        window.location.reload();
        return new Promise<never>(() => {});
      },
    ),
  );
}

const SignupPage = page(() => import('@/pages/SignupPage'));
const ForgotPasswordPage = page(() => import('@/pages/ForgotPasswordPage'));
const HomePage = page(() => import('@/pages/HomePage'));
const ProductsPage = page(() => import('@/pages/products/ProductsPage'));
const ImportProductsPage = page(() => import('@/pages/products/ImportProductsPage'));
const ProductFormPage = page(() => import('@/pages/products/ProductFormPage'));
const CollectionsPage = page(() => import('@/pages/products/CollectionsPage'));
const ThemesPage = page(() => import('@/pages/storefront/ThemesPage'));
const LandingPagesPage = page(() => import('@/pages/storefront/LandingPagesPage'));
const CheckoutSettingsPage = page(() => import('@/pages/settings/CheckoutSettingsPage'));
const ShippingSettingsPage = page(() => import('@/pages/settings/ShippingSettingsPage'));
const FacebookPixelSettingsPage = page(() => import('@/pages/settings/FacebookPixelSettingsPage'));
const DomainsPage = page(() => import('@/pages/settings/DomainsPage'));
const ConnectedAppsPage = page(() => import('@/pages/settings/ConnectedAppsPage'));
const FraudSettingsPage = page(() => import('@/pages/settings/FraudSettingsPage'));
const OrdersPage = page(() => import('@/pages/storefront/OrdersPage'));
const CustomersPage = page(() => import('@/pages/customers/CustomersPage'));
const CustomerDetailPage = page(() => import('@/pages/customers/CustomerDetailPage'));
const AppsPage = page(() => import('@/pages/apps/AppsPage'));
const FacebookInstagramPage = page(() => import('@/pages/apps/FacebookInstagramPage'));
const AbandonedCheckoutsPage = page(() => import('@/pages/storefront/AbandonedCheckoutsPage'));
const FilesPage = page(() => import('@/pages/files/FilesPage'));
const RecordingsPage = page(() => import('@/pages/recordings/RecordingsPage'));
const RecordingPage = page(() => import('@/pages/recordings/RecordingPage'));
const ContentEditorPage = page(() => import('@/pages/content/ContentEditorPage'));
const CodeEditorPage = page(() => import('@/pages/storefront/imported/CodeEditorPage'));
const ImportCodePage = page(() => import('@/pages/storefront/imported/ImportCodePage'));
const ImportThemePage = page(() => import('@/pages/storefront/imported/ImportThemePage'));
const ThemeCodeEditorPage = page(() => import('@/pages/storefront/imported/ThemeCodeEditorPage'));
const AuthorizePage = page(() => import('@/pages/oauth/AuthorizePage'));
const AnalyticsPage = page(() => import('@/pages/analytics/AnalyticsPage'));
const LiveViewPage = page(() => import('@/pages/analytics/LiveViewPage'));
const MarketingPage = page(() => import('@/pages/analytics/MarketingPage'));
const DiscountsPage = page(() => import('@/pages/discounts/DiscountsPage'));
const DiscountFormPage = page(() => import('@/pages/discounts/DiscountFormPage'));

function usePreloadPages() {
  useEffect(() => {
    let cancelled = false;
    const next = async (i: number) => {
      if (cancelled || i >= loaders.length) return;
      await loaders[i]().catch(() => {});
      idle(() => void next(i + 1));
    };
    const idle = (run: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(run) : setTimeout(run, 200));
    const start = setTimeout(() => idle(() => void next(0)), 1500);
    return () => {
      cancelled = true;
      clearTimeout(start);
    };
  }, []);
}

export default function App() {
  usePreloadPages();
  return (
    <AuthProvider>
      <UpdateNotice />
      <PageErrorBoundary>
      {/* Pages outside the admin frame; AdminLayout has its own, so its sidebar stays put. */}
      <Suspense
        fallback={
          <div className="p-6">
            <PageLoading />
          </div>
        }
      >
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        {/* Old emailed reset links; resets use a code now. */}
        <Route path="/reset-password" element={<Navigate to="/forgot-password" replace />} />

        {/* Full-screen theme editor — deliberately outside AdminLayout so it
            renders with none of the admin chrome (sidebar/topbar), matching
            how Shopify's own theme editor takes over the whole viewport. */}
        <Route
          path="/storefront/editor"
          element={
            <ProtectedRoute>
              <ContentEditorPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/storefront/code-editor"
          element={
            <ProtectedRoute>
              <CodeEditorPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/storefront/theme-code"
          element={
            <ProtectedRoute>
              <ThemeCodeEditorPage />
            </ProtectedRoute>
          }
        />

        {/* OAuth consent screen a third-party app (zetsales) redirects the
            merchant's browser to — its own full-screen layout, not the admin
            chrome, matching Shopify's own app-install consent screens. */}
        <Route
          path="/oauth/authorize"
          element={
            <ProtectedRoute>
              <AuthorizePage />
            </ProtectedRoute>
          }
        />

        <Route
          element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/home" element={<HomePage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/abandoned" element={<AbandonedCheckoutsPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/import" element={<ImportProductsPage />} />
          <Route path="/products/new" element={<ProductFormPage />} />
          <Route path="/products/:id/edit" element={<ProductFormPage />} />
          <Route path="/products/collections" element={<CollectionsPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
          <Route path="/storefront" element={<ThemesPage />} />
          <Route path="/storefront/landing-pages" element={<LandingPagesPage />} />
          <Route path="/storefront/landing-pages/import" element={<ImportCodePage />} />
          <Route path="/storefront/themes/create" element={<ImportThemePage />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/recordings" element={<RecordingsPage />} />
          <Route path="/recordings/:id" element={<RecordingPage />} />
          <Route path="/marketing" element={<MarketingPage />} />
          <Route path="/discounts" element={<DiscountsPage />} />
          <Route path="/discounts/new" element={<DiscountFormPage />} />
          <Route path="/discounts/:id" element={<DiscountFormPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/analytics/live" element={<LiveViewPage />} />
          <Route path="/apps" element={<AppsPage />} />
          <Route path="/apps/facebook-instagram" element={<FacebookInstagramPage />} />
          <Route path="/b2b" element={<PlaceholderPage title="B2B" />} />
          <Route path="/channels" element={<PlaceholderPage title="Channels" />} />
          <Route path="/settings" element={<PlaceholderPage title="Settings" />} />
          <Route path="/settings/checkout" element={<CheckoutSettingsPage />} />
          <Route path="/settings/shipping" element={<ShippingSettingsPage />} />
          <Route path="/settings/fraud" element={<FraudSettingsPage />} />
          <Route path="/settings/facebook-pixel" element={<FacebookPixelSettingsPage />} />
          <Route path="/settings/domains" element={<DomainsPage />} />
          <Route path="/settings/connected-apps" element={<ConnectedAppsPage />} />
        </Route>
      </Routes>
      </Suspense>
      </PageErrorBoundary>
    </AuthProvider>
  );
}
