import React from 'react';
import { useStore } from '../../context/StoreContext';
import { IMAGES } from '../../data/seedData';
import { SafeImage } from '../../components/SafeImage';

export const SiteAbout: React.FC = () => {
  const { cms } = useStore();

  return (
    <div className="flex-1 px-gutter-lg py-section max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start border-b border-dark-outline-variant/40 pb-section">
        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            درباره استودیو آلیمُدز
          </span>
          <h1 className="font-display text-display-lg font-black text-dark-on-surface text-balance">
            {cms.aboutHeadline}
          </h1>
          <p className="font-body text-body-lg font-medium text-dark-on-surface-variant text-pretty">
            {cms.aboutBio}
          </p>
        </div>
        <div className="lg:col-span-5 rounded-lg overflow-hidden border border-dark-outline-variant/40 bg-dark-surface-container-low">
          <SafeImage
            src={IMAGES.portfolioDark}
            alt="معرفی استودیو ALIMODES"
            fallbackLabel="ALIMODES STUDIO"
            className="w-full aspect-[16/10] object-cover"
          />
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <article className="border border-dark-outline-variant/40 rounded-lg p-gutter-lg bg-dark-surface-container-low flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            ۰۱ / فلسفه طراحی
          </span>
          <h2 className="font-title text-title-lg font-extrabold text-dark-on-surface">
            حرکت دقیق و هدفمند
          </h2>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            هر انیمیشن، انتقال صفحه و شیدر سه‌بعدی در خدمت وضوح روایت و تجربه کاربری لمسی طراحی می‌شود—بدون شلوغی اضافه.
          </p>
        </article>
        <article className="border border-dark-outline-variant/40 rounded-lg p-gutter-lg bg-dark-surface-container-low flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            ۰۲ / تکنولوژی
          </span>
          <h2 className="font-title text-title-lg font-extrabold text-dark-on-surface">
            WebGL، Three.js و Next.js
          </h2>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            ساخته‌شده برای اجرای روان ۶۰ فریم بر ثانیه در دسکتاپ و موبایل با کدنویسی استاندارد، تایپوگرافی دقیق فارسی و بهینه‌سازی سئو.
          </p>
        </article>
        <article className="border border-dark-outline-variant/40 rounded-lg p-gutter-lg bg-dark-surface-container-low flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            ۰۳ / تحویل و پشتیبانی
          </span>
          <h2 className="font-title text-title-lg font-extrabold text-dark-on-surface">
            قالب‌های آماده و پروژه‌های اختصاصی
          </h2>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            امکان خرید فوری قالب‌های استاندارد فروشگاهی و استودیویی یا سفارش طراحی اختصاصی متناسب با هویت برند شما.
          </p>
        </article>
      </section>
    </div>
  );
};
