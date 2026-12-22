import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { PortfolioProject } from '../../types';
import { SafeImage } from '../../components/SafeImage';
import { SilentVideoPreview } from '../../components/SilentVideoPreview';
import { resolveTelegramUrl } from '../../utils/telegram';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const SiteHome: React.FC = () => {
  const {
    navigate,
    projects,
    products,
    cms,
    storeSettings,
    addToCart,
    openCheckoutForProduct,
  } = useStore();
  const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);

  const productForProject = (project: PortfolioProject) =>
    project.linkedProductId
      ? products.find((p) => p.id === project.linkedProductId)
      : undefined;

  const selectedProduct = selectedProject ? productForProject(selectedProject) : null;

  return (
    <div>
      {/* Hero Section */}
      <section className="min-h-[760px] flex flex-col justify-between px-gutter-lg py-section max-w-[1440px] w-full mx-auto border-b border-dark-outline-variant/40">
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-gutter-md py-section">
          <span className="font-label text-label-lg font-bold text-dark-on-surface-variant">
            {cms.heroKicker}
          </span>
          <h1 className="font-display text-display-lg sm:text-[48px] sm:leading-[60px] font-black tracking-tight text-dark-on-surface text-balance max-w-4xl">
            {cms.heroTitle}
          </h1>
          <p className="font-body text-body-lg text-dark-on-surface-variant max-w-2xl text-pretty mt-2">
            {cms.heroPersTitle}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-gutter-lg pt-gutter-lg">
          <p className="font-body text-body-md text-dark-on-surface-variant max-w-md text-pretty">
            {cms.heroSubtitle}
          </p>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <button
              type="button"
              onClick={() => navigate('site-work')}
              className="px-gutter-lg py-gutter-sm rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-lg font-bold hover:bg-dark-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {cms.heroCtaText}
            </button>
            <button
              type="button"
              onClick={() => navigate('site-contact')}
              className="px-gutter-lg py-gutter-sm rounded-full border border-dark-outline-variant text-dark-on-surface font-label text-label-lg font-bold hover:border-dark-on-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              سفارش پروژه اختصاصی
            </button>
          </div>
        </div>
      </section>

      {/* Selected Work & Templates Grid */}
      <section className="px-gutter-lg py-section max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-xl">
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
              نمونه‌کارها و قالب‌های آماده
            </span>
            <h2 className="font-headline text-headline-lg font-extrabold text-dark-on-surface text-balance">
              {cms.featuredTitle}
            </h2>
          </div>
          <p className="font-body text-body-md text-dark-on-surface-variant max-w-md text-pretty">
            مجموعه‌ای از پروژه‌های تعاملی، طراحی سه‌بعدی و قالب‌های آماده فروشگاهی با پشتیبانی کامل فارسی و پنل مدیریت اختصاصی.
          </p>
        </header>

        {/* 6 Products Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
          {projects.map((project) => {
            const product = productForProject(project);
            const effectivePrice = product
              ? product.discountPrice ?? product.price
              : undefined;

            return (
              <article
                key={project.id}
                onClick={() => setSelectedProject(project)}
                className="group flex flex-col justify-between gap-gutter-md border border-dark-outline-variant/40 rounded-lg p-gutter-md bg-dark-surface-container-low hover:border-dark-outline transition-colors cursor-pointer"
              >
                <div className="flex flex-col gap-gutter-md">
                  <div className="rounded-md overflow-hidden border border-dark-outline-variant/50 bg-dark-surface-container-lowest aspect-[16/10]">
                    <SilentVideoPreview
                      src={project.video}
                      poster={project.image}
                      alt={project.title}
                      fallbackLabel={project.fallbackLabel}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <h3 className="font-title text-title-lg font-extrabold text-dark-on-surface group-hover:text-dark-primary transition-colors">
                        {project.title}
                      </h3>
                      <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                        {project.tags.join(' · ')} · {project.year}
                      </span>
                    </div>
                    <span
                      className="material-symbols-outlined text-title-lg text-dark-on-surface group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                      aria-hidden="true"
                    >
                      arrow_outward
                    </span>
                  </div>
                  <p className="font-body text-body-sm font-medium text-dark-on-surface-variant text-pretty">
                    {project.description}
                  </p>
                </div>

                {/* Buy Template CTA inside every card */}
                {product && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40">
                    <div className="flex flex-col">
                      <span className="font-label text-label-sm text-dark-on-surface-variant">
                        قیمت نسخه آماده قالب
                      </span>
                      <span className="font-title text-title-md font-extrabold text-dark-on-surface tabular-nums">
                        {formatToman(effectivePrice || 0)}
                      </span>
                    </div>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(product.id, false);
                        }}
                        className="px-gutter-md py-2 rounded-full border border-dark-outline-variant text-dark-on-surface font-label text-label-md font-bold hover:border-dark-on-surface transition-colors whitespace-nowrap cursor-pointer"
                      >
                        افزودن به سبد
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCheckoutForProduct(product.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-extrabold hover:bg-dark-primary whitespace-nowrap cursor-pointer"
                      >
                        <span>خرید قالب</span>
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          shopping_bag
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="flex justify-center pt-gutter-md">
          <button
            type="button"
            onClick={() => navigate('site-work')}
            className="inline-flex items-center gap-gutter-sm px-gutter-xl py-gutter-sm rounded-full border border-dark-outline-variant text-dark-on-surface font-label text-label-lg font-bold hover:border-dark-on-surface transition-colors cursor-pointer"
          >
            <span>مشاهده همه قالب‌ها و نمونه‌کارها</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
          </button>
        </div>
      </section>

      {/* Bold Persian Template Purchase Modal */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-gutter-md"
          onClick={() => setSelectedProject(null)}
        >
          <div
            dir="rtl"
            className="w-full max-w-2xl rounded-lg border border-dark-outline-variant bg-dark-surface-container-low overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[16/9] bg-dark-surface-container-lowest border-b border-dark-outline-variant">
              {selectedProject.video ? (
                <SilentVideoPreview
                  src={selectedProject.video}
                  poster={selectedProject.image}
                  alt={selectedProject.title}
                  fallbackLabel={selectedProject.fallbackLabel}
                  className="w-full h-full object-cover"
                />
              ) : (
                <SafeImage
                  src={selectedProject.image}
                  alt={selectedProject.title}
                  fallbackLabel={selectedProject.fallbackLabel}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                    {selectedProject.tags.join(' · ')} · {selectedProject.year}
                  </span>
                  <h3 className="font-headline text-headline-md font-black text-dark-on-surface mt-1">
                    {selectedProject.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  aria-label="بستن پنجره"
                  className="w-9 h-9 rounded-md border border-dark-outline-variant text-dark-on-surface hover:bg-dark-surface-container flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              <p className="font-body text-body-md font-bold text-dark-on-surface-variant">
                {selectedProject.description}
              </p>

              {selectedProduct && (
                <div className="rounded-md border border-dark-outline-variant/60 bg-dark-surface-container-lowest p-gutter-md flex flex-col gap-gutter-md">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                        نسخه قابل فروش قالب · کد {selectedProduct.model} · موجودی: {toPersianDigits(selectedProduct.stock)}
                      </span>
                      <span className="font-title text-title-md font-black text-dark-on-surface">
                        {selectedProduct.name}
                      </span>
                      <p className="font-body text-body-sm font-bold text-dark-on-surface-variant">
                        {selectedProduct.shortDescription}
                      </p>
                    </div>
                    <div className="flex flex-col sm:items-end shrink-0">
                      {selectedProduct.discountPrice && (
                        <span className="font-body text-body-sm line-through text-dark-on-surface-variant tabular-nums">
                          {formatToman(selectedProduct.price)}
                        </span>
                      )}
                      <span className="font-headline text-headline-md font-black text-dark-on-surface tabular-nums">
                        {formatToman(selectedProduct.discountPrice ?? selectedProduct.price)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40">
                    <a
                      href={resolveTelegramUrl(storeSettings.telegramLink || selectedProduct.telegramLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-gutter-md py-2 rounded-full border border-dark-outline-variant font-label text-label-md font-bold text-dark-on-surface hover:border-dark-on-surface whitespace-nowrap cursor-pointer"
                    >
                      سفارش در تلگرام
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProject(null);
                        openCheckoutForProduct(selectedProduct.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-extrabold hover:bg-dark-primary whitespace-nowrap cursor-pointer"
                    >
                      <span>خرید قالب و ثبت سفارش</span>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        shopping_bag
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
