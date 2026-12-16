import React from 'react';
import { useStore } from '../../context/StoreContext';

const SERVICES = [
  {
    index: '۰۱ / سه‌بعدی و WEBGL',
    title: 'طراحی تجربه‌های تعاملی سه‌بعدی وب',
    desc: 'پیاده‌سازی صحنه‌های اختصاصی Three.js و WebGL، نمایش سه‌بعدی محصولات و روایت‌های بصری روان در مرورگر.',
  },
  {
    index: '۰۲ / فروشگاه و قالب',
    title: 'فروشگاه‌های ادیتوریال و قالب‌های آماده',
    desc: 'طراحی فروشگاه‌های مینیمال با نرخ تبدیل بالا، داشبورد مدیریت کامل فارسی، سبد خرید پیشرفته و اتصال به پرداخت.',
  },
  {
    index: '۰۳ / موشن و تعامل',
    title: 'موشن طراحی و میکروتعامل‌ها',
    desc: 'طراحی ترنزیشن‌های اختصاصی صفحات، تایپوگرافی پویا و انیمیشن‌های اسکرول برای تمایز هویت دیجیتال برند شما.',
  },
  {
    index: '۰۴ / دیزاین سیستم',
    title: 'سیستم‌های طراحی و پنل‌های مدیریت',
    desc: 'معماری کامل توکن‌های رابط کاربری و ساخت پنل‌های مدیریتی دقیق برای کنترل محصولات، سفارش‌ها و محتوا.',
  },
];

export const SiteServices: React.FC = () => {
  const { navigate } = useStore();

  return (
    <div className="flex-1 px-gutter-lg py-section max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-xl">
      <header className="flex flex-col gap-gutter-sm border-b border-dark-outline-variant/40 pb-gutter-lg">
        <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
          توانمندی‌ها و حوزه‌های تخصصی
        </span>
        <h1 className="font-display text-display-lg font-black text-dark-on-surface">
          خدمات استودیو ALIMODES
        </h1>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        {SERVICES.map((svc) => (
          <article
            key={svc.index}
            className="border border-dark-outline-variant/40 rounded-lg p-gutter-xl bg-dark-surface-container-low flex flex-col justify-between gap-gutter-lg"
          >
            <div className="flex flex-col gap-gutter-sm">
              <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                {svc.index}
              </span>
              <h2 className="font-headline text-headline-md font-black text-dark-on-surface">
                {svc.title}
              </h2>
              <p className="font-body text-body-md text-dark-on-surface-variant">{svc.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('site-contact')}
              className="self-start inline-flex items-center gap-1.5 px-gutter-lg py-2 rounded-full border border-dark-outline-variant font-label text-label-md font-bold hover:border-dark-on-surface text-dark-on-surface transition-colors cursor-pointer"
            >
              <span>استعلام و سفارش پروژه</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
          </article>
        ))}
      </div>
    </div>
  );
};
