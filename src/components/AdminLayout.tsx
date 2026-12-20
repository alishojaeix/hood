import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { RouteId } from '../types';
import { SafeImage } from './SafeImage';
import { IMAGES } from '../data/seedData';
import { toPersianDigits } from '../utils/formatters';

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  backRoute?: RouteId;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  subtitle,
  headerActions,
  backRoute,
  children,
}) => {
  const {
    route,
    navigate,
    pendingOrdersCount,
    storeSettings,
    setSettingsSectionAnchor,
    notify,
  } = useStore();
  const { logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems: {
    id: RouteId;
    label: string;
    icon: string;
    badge?: number;
    anchor?: string;
    matchRoutes?: RouteId[];
  }[] = [
    { id: 'admin-dashboard', label: 'داشبورد', icon: 'dashboard' },
    {
      id: 'admin-products',
      label: 'محصولات',
      icon: 'inventory_2',
      matchRoutes: ['admin-products', 'admin-product-editor'],
    },
    { id: 'admin-categories', label: 'دسته‌بندی‌ها', icon: 'category' },
    { id: 'admin-orders', label: 'سفارش‌ها', icon: 'shopping_bag', badge: pendingOrdersCount },
    { id: 'admin-customers', label: 'مشتریان', icon: 'group' },
    { id: 'admin-discounts', label: 'کدهای تخفیف', icon: 'confirmation_number' },
    { id: 'admin-cms', label: 'محتوای سایت', icon: 'web' },
    { id: 'admin-payment-settings', label: 'تنظیمات پرداخت', icon: 'credit_card' },
    { id: 'admin-settings', label: 'تنظیمات', icon: 'settings', anchor: 'seo' },
  ];

  const handleNavClick = (item: (typeof navItems)[number]) => {
    setSidebarOpen(false);
    if (item.anchor) {
      setSettingsSectionAnchor(item.anchor);
    } else {
      setSettingsSectionAnchor(null);
    }
    navigate(item.id);
  };

  return (
    <div dir="rtl" className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface font-body antialiased">
      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-light-scrim/40 z-40 lg:hidden"
        />
      )}

      {/* Persistent RTL Sidebar */}
      <aside
        className={`max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-50 ${
          sidebarOpen ? 'max-lg:translate-x-0' : 'max-lg:translate-x-full'
        } w-64 shrink-0 bg-light-surface-container-lowest border-l border-light-outline-variant flex flex-col justify-between min-h-screen lg:static lg:translate-x-0 max-lg:transition-transform duration-surface-enter`}
      >
        <div className="flex flex-col gap-gutter-lg p-gutter-md">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs">
            <button
              type="button"
              onClick={() => navigate('admin-dashboard')}
              className="flex items-center gap-gutter-sm text-right cursor-pointer"
            >
              <SafeImage
                src={IMAGES.logo}
                alt={`لوگوی ${storeSettings.storeName}`}
                fallbackLabel="AL"
                className="w-9 h-9 rounded-md object-cover border border-light-outline-variant"
              />
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-light-on-surface tracking-tight">
                  {storeSettings.storeName}
                </span>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  پنل مدیریت
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="بستن منو"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="منوی اصلی مدیریت" className="flex flex-col gap-gutter-xs">
            {navItems.map((item, idx) => {
              const isSeo = item.anchor === 'seo';
              const isActive = isSeo
                ? false
                : item.matchRoutes
                ? item.matchRoutes.includes(route)
                : route === item.id;

              return (
                <button
                  key={`${item.id}-${idx}`}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-md font-label text-label-lg transition-colors duration-state-change cursor-pointer ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-title-lg"
                      style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full font-label text-label-md tabular-nums ${
                        isActive
                          ? 'bg-light-surface-container-lowest/20 text-light-on-primary'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      {toPersianDigits(item.badge)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Links */}
        <div className="flex flex-col gap-gutter-xs p-gutter-md border-t border-light-outline-variant">
          <button
            type="button"
            onClick={() => navigate('site-home')}
            className="w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-md text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change font-label text-label-lg cursor-pointer"
          >
            <span className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                storefront
              </span>
              <span>مشاهده فروشگاه</span>
            </span>
            <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">
              open_in_new
            </span>
          </button>
          <button
            type="button"
            onClick={async () => {
              setSidebarOpen(false);
              await logout();
              notify('از حساب کاربری خارج شدید.', 'info');
              navigate('site-login');
            }}
            className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md text-light-error hover:bg-light-error-container/40 transition-colors duration-state-change font-label text-label-lg cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              logout
            </span>
            <span>خروج</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="باز کردن منو"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                menu
              </span>
            </button>
            {backRoute && (
              <button
                type="button"
                onClick={() => navigate(backRoute)}
                aria-label="بازگشت"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            )}
            <div className="flex flex-col">
              <h1 className="font-headline text-headline-md text-light-on-surface">{title}</h1>
              {subtitle && (
                <p className="font-body text-body-sm text-light-on-surface-variant hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {headerActions && <div className="flex items-center gap-gutter-sm">{headerActions}</div>}
        </header>

        <main className="flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          {children}
        </main>
      </div>
    </div>
  );
};
