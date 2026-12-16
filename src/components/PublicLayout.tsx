import React from 'react';
import { IMAGES } from '../data/seedData';
import { useStore } from '../context/StoreContext';
import { RouteId } from '../types';
import { SafeImage } from './SafeImage';
import { toPersianDigits } from '../utils/formatters';

interface PublicLayoutProps {
  children: React.ReactNode;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({ children }) => {
  const { route, navigate, cms, storeSettings, cartCount } = useStore();

  const isLightCheckout = route === 'site-cart' || route === 'site-checkout';

  const navItems: { id: RouteId; label: string }[] = [
    { id: 'site-home', label: 'صفحه اصلی' },
    { id: 'site-work', label: 'قالب‌ها و نمونه‌کارها' },
    { id: 'site-about', label: 'درباره ما' },
    { id: 'site-services', label: 'خدمات' },
    { id: 'site-contact', label: 'تماس با ما' },
  ];

  return (
    <div
      dir="rtl"
      className={`min-h-screen flex flex-col font-body antialiased ${
        isLightCheckout
          ? 'bg-[#F5F7FA] text-light-on-surface'
          : 'bg-dark-surface-container-lowest text-dark-on-surface'
      }`}
    >
      {/* Persian RTL Top Navbar */}
      <header
        className={`sticky top-0 z-30 backdrop-blur-sm border-b px-gutter-lg py-3.5 ${
          isLightCheckout
            ? 'bg-white/95 border-light-outline-variant/60 text-light-on-surface'
            : 'bg-dark-surface-container-lowest/95 border-dark-outline-variant/40 text-dark-on-surface'
        }`}
      >
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('site-home')}
            className="flex items-center gap-gutter-sm shrink-0 text-right cursor-pointer"
          >
            <SafeImage
              src={IMAGES.logo}
              alt={`لوگوی ${storeSettings.storeName}`}
              fallbackLabel="AL"
              className={`w-8 h-8 rounded-md object-cover border ${
                isLightCheckout ? 'border-light-outline-variant' : 'border-dark-outline-variant'
              }`}
            />
            <span
              className={`font-headline text-title-md font-extrabold tracking-tight whitespace-nowrap ${
                isLightCheckout ? 'text-light-on-surface' : 'text-dark-on-surface'
              }`}
            >
              آلیمُدز
            </span>
          </button>

          {/* Zone 2: Persian Nav Links */}
          <nav
            aria-label="منوی اصلی سایت"
            className="hidden md:flex items-center gap-6 overflow-x-auto"
          >
            {navItems.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`font-label text-body-md font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? isLightCheckout
                        ? 'text-info underline underline-offset-8'
                        : 'text-dark-on-surface underline underline-offset-8'
                      : isLightCheckout
                      ? 'text-light-on-surface-variant hover:text-light-on-surface'
                      : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Cart Icon + Admin Action */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => navigate('site-cart')}
              aria-label="سبد خرید"
              title="مشاهده سبد خرید"
              className={`relative inline-flex items-center justify-center w-10 h-10 rounded-full border transition-colors cursor-pointer ${
                isLightCheckout
                  ? 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-info'
                  : 'border-dark-outline-variant bg-dark-surface-container-low text-dark-on-surface hover:border-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                shopping_bag
              </span>
              {cartCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-5 h-5 px-1 rounded-full bg-info text-white font-label text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {toPersianDigits(cartCount)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('admin-dashboard')}
              className={`inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-full border font-label text-label-md font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLightCheckout
                  ? 'border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  : 'border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface hover:border-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                admin_panel_settings
              </span>
              <span>پنل مدیریت</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <nav
          aria-label="منوی موبایل"
          className="flex md:hidden items-center gap-4 overflow-x-auto pt-2.5 mt-2.5 border-t border-dark-outline-variant/20"
        >
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`font-label text-label-md font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? isLightCheckout
                      ? 'text-info'
                      : 'text-dark-on-surface underline underline-offset-4'
                    : isLightCheckout
                    ? 'text-light-on-surface-variant'
                    : 'text-dark-on-surface-variant'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">{children}</main>

      {/* Editorial Footer */}
      {!isLightCheckout && (
        <footer className="border-t border-dark-outline-variant/40 px-gutter-lg py-section">
          <div className="max-w-[1440px] mx-auto flex flex-col gap-gutter-xl">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                  آماده ساخت پروژه بعدی شما هستیم
                </span>
                <a
                  href={`mailto:${cms.contactEmail}`}
                  dir="ltr"
                  className="font-mono text-headline-md sm:text-headline-lg font-extrabold tracking-tight text-dark-on-surface hover:text-dark-on-surface-variant transition-colors break-all text-right"
                >
                  {cms.contactEmail}
                </a>
              </div>
              <nav aria-label="منوی فوتر" className="flex flex-wrap items-center gap-gutter-lg">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className="font-label text-label-lg font-bold text-dark-on-surface-variant hover:text-dark-on-surface cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => navigate('site-cart')}
                  className="font-label text-label-lg font-bold text-dark-on-surface-variant hover:text-dark-on-surface cursor-pointer"
                >
                  سبد خرید ({toPersianDigits(cartCount)})
                </button>
              </nav>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-lg border-t border-dark-outline-variant/40 font-body text-body-sm text-dark-on-surface-variant">
              <span>{cms.footerCopyright}</span>
              <span>{cms.footerTagline}</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};
