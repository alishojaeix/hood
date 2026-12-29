import React from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PublicLayout } from './components/PublicLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { SiteHome } from './pages/site/SiteHome';
import { SiteWork } from './pages/site/SiteWork';
import { SiteAbout } from './pages/site/SiteAbout';
import { SiteServices } from './pages/site/SiteServices';
import { SiteContact } from './pages/site/SiteContact';
import { SiteLogin } from './pages/site/SiteLogin';
import { SiteCheckout } from './pages/site/SiteCheckout';
import { SiteAccount } from './pages/site/SiteAccount';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminProducts } from './pages/admin/AdminProducts';
import { AdminProductEditor } from './pages/admin/AdminProductEditor';
import { AdminCategories } from './pages/admin/AdminCategories';
import { AdminOrders } from './pages/admin/AdminOrders';
import { AdminCustomers } from './pages/admin/AdminCustomers';
import { AdminDiscounts } from './pages/admin/AdminDiscounts';
import { AdminCMS } from './pages/admin/AdminCMS';
import { AdminPaymentSettings } from './pages/admin/AdminPaymentSettings';
import { AdminSettings } from './pages/admin/AdminSettings';

const ToastOverlay: React.FC = () => {
  const { toasts, route } = useStore();
  if (toasts.length === 0) return null;

  const isAdmin = route.startsWith('admin-');

  return (
    <div
      aria-live="polite"
      className={`fixed bottom-5 ${isAdmin ? 'left-5' : 'right-5'} z-[100] flex flex-col gap-2 max-w-sm pointer-events-none`}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto px-4 py-3 rounded-md border shadow-lg flex items-center gap-2 text-sm font-label ${
            t.tone === 'error'
              ? 'bg-light-error-container text-light-on-error-container border-light-error/30'
              : t.tone === 'info'
              ? 'bg-info-container text-on-info-container border-info/30'
              : 'bg-light-primary text-light-on-primary border-dark-outline-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {t.tone === 'error' ? 'error' : t.tone === 'info' ? 'info' : 'check_circle'}
          </span>
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
};

const AppRouter: React.FC = () => {
  const { route } = useStore();
  const { isAuthenticated, isLoading } = useAuth();

  const isAdminRoute = route.startsWith('admin-');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-dark-surface-container-lowest">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-info"></div>
      </div>
    );
  }

  const renderPage = () => {
    switch (route) {
      case 'site-home':
        return (
          <PublicLayout>
            <SiteHome />
          </PublicLayout>
        );
      case 'site-work':
        return (
          <PublicLayout>
            <SiteWork />
          </PublicLayout>
        );
      case 'site-about':
        return (
          <PublicLayout>
            <SiteAbout />
          </PublicLayout>
        );
      case 'site-services':
        return (
          <PublicLayout>
            <SiteServices />
          </PublicLayout>
        );
      case 'site-contact':
        return (
          <PublicLayout>
            <SiteContact />
          </PublicLayout>
        );
      case 'site-login':
        return <SiteLogin />;
      case 'site-account':
        return (
          <ProtectedRoute allowedRoles={['customer']}>
            <SiteAccount />
          </ProtectedRoute>
        );
      case 'site-cart':
      case 'site-checkout':
        return (
          <PublicLayout>
            <SiteCheckout />
          </PublicLayout>
        );
      default:
        return (
          <PublicLayout>
            <SiteHome />
          </PublicLayout>
        );
    }
  };

  const renderAdminPage = () => {
    switch (route) {
      case 'admin-dashboard':
        return <AdminDashboard />;
      case 'admin-products':
        return <AdminProducts />;
      case 'admin-product-editor':
        return <AdminProductEditor />;
      case 'admin-categories':
        return <AdminCategories />;
      case 'admin-orders':
        return <AdminOrders />;
      case 'admin-customers':
        return <AdminCustomers />;
      case 'admin-discounts':
        return <AdminDiscounts />;
      case 'admin-cms':
        return <AdminCMS />;
      case 'admin-payment-settings':
        return <AdminPaymentSettings />;
      case 'admin-settings':
        return <AdminSettings />;
      default:
        return <AdminDashboard />;
    }
  };

  return (
    <>
      {isAdminRoute ? (
        <ProtectedRoute allowedRoles={['super_admin']}>
          {renderAdminPage()}
        </ProtectedRoute>
      ) : (
        renderPage()
      )}
      <ToastOverlay />
    </>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <AppRouter />
      </StoreProvider>
    </AuthProvider>
  );
}
