import React, { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { navigate } = useStore();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('site-login');
    }
  }, [isLoading, isAuthenticated, navigate]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-info"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md bg-light-surface-container-low border border-light-outline-variant rounded-lg p-6">
          <h2 className="font-headline text-headline-lg text-light-on-surface mb-4">دسترسی مجاز نیست</h2>
          <p className="font-body text-body-md text-light-on-surface-variant mb-6">
            شما دسترسی کافی برای مشاهده این صفحه ندارید.
          </p>
          <button
            onClick={() => navigate('site-home')}
            className="px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg cursor-pointer"
          >
            بازگشت به صفحه اصلی
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
