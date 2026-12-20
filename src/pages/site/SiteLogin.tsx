import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';

export const SiteLogin: React.FC = () => {
  const { navigate } = useStore();
  const { adminLogin, error, setError } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await adminLogin(username.trim(), password);
      navigate('admin-dashboard');
    } catch {
      // adminLogin() already calls setError on failure
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen flex flex-col items-center justify-center bg-light-surface-container-lowest text-light-on-surface font-body antialiased"
    >
      <div className="max-w-md w-full bg-light-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm">
        <div className="flex flex-col items-center gap-gutter-sm mb-gutter-lg">
          <span className="material-symbols-outlined text-[48px] text-primary">admin_panel_settings</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">ورود به پنل مدیریت</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            لطفاً اطلاعات حساب کاربری خود را وارد کنید.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-sm">
            <label className="font-label text-label-lg text-light-on-surface">نام کاربری</label>
            <input
              type="text"
              autoComplete="username"
              required
              disabled={isSubmitting}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              placeholder="username"
            />
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <label className="font-label text-label-lg text-light-on-surface">رمز عبور</label>
            <input
              type="password"
              autoComplete="current-password"
              required
              disabled={isSubmitting}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-md bg-light-error-container text-light-on-error-container border border-light-outline-variant/30 text-light-on-error">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                error
              </span>
              <span className="font-body text-body-sm">{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full px-gutter-md py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-state-change"
          >
            {isSubmitting ? 'ورود...' : 'ورود به پنل'}
          </button>
        </form>

        <div className="mt-gutter-lg flex items-center justify-center gap-gutter-sm text-light-on-surface-variant font-label text-label-md">
          <span>مراجعه به فروشگاه</span>
          <button
            type="button"
            onClick={() => navigate('site-home')}
            className="text-primary hover:underline cursor-pointer font-label text-label-md"
          >
            اینجا کلیک کنید
          </button>
        </div>
      </div>
    </div>
  );
};
export default SiteLogin;
