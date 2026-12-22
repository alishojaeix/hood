import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { PortfolioProject, Product } from '../../types';
import { SilentVideoPreview } from '../../components/SilentVideoPreview';
import { formatToman, toPersianDigits } from '../../utils/formatters';
import { resolveTelegramUrl } from '../../utils/telegram';

const FILTER_TAGS = ['همه', 'سه‌بعدی', 'وب‌جی‌ال', 'موشن', 'طراحی وب'] as const;

export const SiteWork: React.FC = () => {
  const {
    projects,
    products,
    productsStatus,
    retryProducts,
    storeSettings,
    addToCart,
    openCheckoutForProduct,
  } = useStore();
  const [activeFilter, setActiveFilter] = useState<string>('همه');
  const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);
  const [selectedProductModal, setSelectedProductModal] = useState<Product | null>(null);

  const safeProjects = projects ?? [];
  const safeProducts = products ?? [];

  const filtered =
    activeFilter === 'همه'
      ? safeProjects
      : safeProjects.filter((p) => p.tags.includes(activeFilter));

  // Only resolve an explicit project ↔ product relationship. Never fall back to
  // products[0]: products load asynchronously and may be empty, which used to
  // crash the page with "Cannot read properties of undefined".
  const getProductForProject = (project: PortfolioProject): Product | undefined =>
    project.linkedProductId
      ? safeProducts.find((p) => p.id === project.linkedProductId)
      : undefined;

  const getProjectForProduct = (productId: string) =>
    safeProjects.find((p) => p.linkedProductId === productId);

  const linkedProduct = selectedProject ? getProductForProject(selectedProject) : undefined;

  const publishedProducts = safeProducts.filter((p) => p.status === 'published');

  return (
    <div className="flex-1 px-gutter-lg py-section max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-xl">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg border-b border-dark-outline-variant/40 pb-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            آرشیو پروژه‌ها و فروشگاه قالب · ۱۴۰۵
          </span>
          <h1 className="font-display text-display-lg font-black text-dark-on-surface">
            نمونه‌کارها و قالب‌های آماده
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-xs">
          {FILTER_TAGS.map((tag) => {
            const isActive = activeFilter === tag;
            const label =
              tag === 'همه' ? `همه (${toPersianDigits(safeProjects.length)})` : tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveFilter(tag)}
                className={`px-gutter-md py-1.5 rounded-full font-label text-label-md font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-dark-on-surface text-dark-surface-container-lowest'
                    : 'border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Template Cards Grid — data-driven from projects (with optional linked product) */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dark-outline-variant/40 bg-dark-surface-container-low p-gutter-xl text-center font-body text-body-md font-bold text-dark-on-surface-variant">
          قالبی برای این دسته‌بندی ثبت نشده است.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
        {filtered.map((project) => {
          const cardProduct = getProductForProject(project);
          return (
            <article
              key={project.id}
              onClick={() => setSelectedProject(project)}
              className="group flex flex-col justify-between gap-gutter-md border border-dark-outline-variant/40 rounded-lg p-gutter-md bg-dark-surface-container-low hover:border-dark-outline transition-colors cursor-pointer"
            >
              <div className="flex flex-col gap-gutter-sm">
                <div className="w-full aspect-[16/10] rounded-md overflow-hidden bg-dark-surface-container-lowest">
                  <SilentVideoPreview
                    src={project.video}
                    poster={project.image}
                    alt={project.title}
                    fallbackLabel={project.fallbackLabel}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <div className="flex items-start justify-between gap-gutter-sm pt-1">
                  <div>
                    <h2 className="font-title text-title-md font-extrabold text-dark-on-surface">
                      {project.title}
                    </h2>
                    <span className="font-label text-label-sm font-bold text-dark-on-surface-variant">
                      {project.tags.join(' · ')} · {project.year}
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-title-md text-dark-on-surface" aria-hidden="true">
                    arrow_outward
                  </span>
                </div>
                <p className="font-body text-body-sm font-medium text-dark-on-surface-variant">
                  {project.description}
                </p>
              </div>

              {cardProduct ? (
                <div
                  className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="font-title text-title-md font-black text-dark-on-surface tabular-nums">
                    {formatToman(cardProduct.discountPrice ?? cardProduct.price, true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCheckoutForProduct(cardProduct.id)}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-extrabold hover:bg-dark-primary transition-colors cursor-pointer"
                  >
                    <span>خرید قالب</span>
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      shopping_bag
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40">
                  <a
                    href={resolveTelegramUrl(storeSettings.telegramLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="px-gutter-md py-1.5 rounded-full border border-dark-outline-variant font-label text-label-md font-bold text-dark-on-surface hover:border-dark-on-surface"
                  >
                    استعلام در تلگرام
                  </a>
                </div>
              )}
            </article>
          );
        })}
      </div>
      )}

      {/* Storefront Templates Catalog Strip */}
      <section className="pt-gutter-xl border-t border-dark-outline-variant/40 flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
          <div>
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
              فروشگاه رسمی قالب‌های آلیمُدز
            </span>
            <h2 className="font-headline text-headline-lg font-black text-dark-on-surface mt-1">
              قالب‌های آماده و استاندارد برای راه‌اندازی سریع
            </h2>
          </div>
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            تحویل آنی فایل · پرداخت کارت به کارت یا تلگرام
          </span>
        </div>

        {publishedProducts.length === 0 ? (
          <div className="rounded-lg border border-dark-outline-variant/40 bg-dark-surface-container-low p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <span className="font-body text-body-md font-bold text-dark-on-surface-variant">
              {productsStatus.loading
                ? 'در حال بارگذاری قالب‌های فروشگاه…'
                : productsStatus.error
                ? 'فهرست محصولات فروشگاه در حال حاضر در دسترس نیست.'
                : 'هنوز قالب منتشرشده‌ای در فروشگاه ثبت نشده است.'}
            </span>
            {!productsStatus.loading && productsStatus.error && (
              <button
                type="button"
                onClick={() => void retryProducts()}
                className="px-gutter-md py-1.5 rounded-full border border-dark-outline-variant font-label text-label-md font-bold text-dark-on-surface hover:border-dark-on-surface cursor-pointer"
              >
                تلاش مجدد
              </button>
            )}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {publishedProducts.map((product) => {
              const linkedProject = getProjectForProduct(product.id);
              return (
              <article
                key={product.id}
                onClick={() => setSelectedProductModal(product)}
                className="flex flex-col justify-between gap-gutter-md border border-dark-outline-variant/40 rounded-lg p-gutter-md bg-dark-surface-container-low hover:border-dark-outline transition-colors cursor-pointer"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="w-full aspect-[16/10] rounded-md overflow-hidden border border-dark-outline-variant/40">
                    <SilentVideoPreview
                      src={linkedProject?.video ?? product.video}
                      poster={product.mainImage}
                      alt={product.mainImageAlt}
                      fallbackLabel={product.model}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="font-label text-label-sm font-bold text-dark-on-surface-variant">
                    کد {product.model} · موجودی: {toPersianDigits(product.stock)}
                  </span>
                  <h3 className="font-title text-title-md font-black text-dark-on-surface">
                    {product.name}
                  </h3>
                  <p className="font-body text-body-sm font-bold text-dark-on-surface-variant">
                    {product.shortDescription}
                  </p>
                </div>

                <div
                  className="flex items-center justify-between gap-gutter-xs pt-gutter-sm border-t border-dark-outline-variant/40"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex flex-col">
                    {product.discountPrice && (
                      <span className="font-body text-label-sm line-through text-dark-on-surface-variant tabular-nums">
                        {formatToman(product.price, true)}
                      </span>
                    )}
                    <span className="font-title text-title-md font-black text-dark-on-surface tabular-nums">
                      {formatToman(product.discountPrice ?? product.price, true)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => addToCart(product.id, false)}
                      aria-label={`افزودن ${product.name} به سبد`}
                      className="w-9 h-9 rounded-full border border-dark-outline-variant text-dark-on-surface hover:border-dark-on-surface flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        add_shopping_cart
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCheckoutForProduct(product.id)}
                      className="px-gutter-md py-1.5 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-black hover:bg-dark-primary transition-colors cursor-pointer"
                    >
                      خرید قالب
                    </button>
                  </div>
                </div>
              </article>
              );
            })}
        </div>
        )}
      </section>

      {/* Bold Persian Modal for Project */}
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
              <SilentVideoPreview
                src={selectedProject.video}
                poster={selectedProject.image}
                alt={selectedProject.title}
                fallbackLabel={selectedProject.fallbackLabel}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-md">
                <div>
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
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
                </button>
              </div>
              <p className="font-body text-body-md font-bold text-dark-on-surface-variant">
                {selectedProject.description}
              </p>
              {linkedProduct && (
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40">
                  <div className="flex flex-col">
                    <span className="font-title text-title-md font-black text-dark-on-surface">
                      {linkedProduct.name}
                    </span>
                    <span className="font-body text-body-sm font-bold text-dark-on-surface-variant tabular-nums">
                      {formatToman(linkedProduct.discountPrice ?? linkedProduct.price)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <a
                      href={resolveTelegramUrl(storeSettings.telegramLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-gutter-md py-2 rounded-full border border-dark-outline-variant font-label text-label-md font-bold text-dark-on-surface hover:border-dark-on-surface"
                    >
                      سفارش در تلگرام
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProject(null);
                        openCheckoutForProduct(linkedProduct.id);
                      }}
                      className="px-gutter-lg py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-black hover:bg-dark-primary cursor-pointer"
                    >
                      خرید قالب و ثبت سفارش
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bold Persian Modal for Product Template */}
      {selectedProductModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-gutter-md"
          onClick={() => setSelectedProductModal(null)}
        >
          <div
            dir="rtl"
            className="w-full max-w-2xl rounded-lg border border-dark-outline-variant bg-dark-surface-container-low overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[16/9] bg-dark-surface-container-lowest border-b border-dark-outline-variant">
              <SilentVideoPreview
                src={getProjectForProduct(selectedProductModal.id)?.video ?? selectedProductModal.video}
                poster={selectedProductModal.mainImage}
                alt={selectedProductModal.mainImageAlt}
                fallbackLabel={selectedProductModal.model}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-md">
                <div>
                  <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                    کد قالب: {selectedProductModal.model} · دسته‌بندی: {selectedProductModal.category}
                  </span>
                  <h3 className="font-headline text-headline-md font-black text-dark-on-surface mt-1">
                    {selectedProductModal.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProductModal(null)}
                  aria-label="بستن پنجره"
                  className="w-9 h-9 rounded-md border border-dark-outline-variant text-dark-on-surface hover:bg-dark-surface-container flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
                </button>
              </div>
              <p className="font-body text-body-md font-bold text-dark-on-surface">
                {selectedProductModal.shortDescription}
              </p>
              <p className="font-body text-body-sm font-medium text-dark-on-surface-variant">
                {selectedProductModal.fullDescription}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-dark-outline-variant/40">
                <div className="flex flex-col">
                  {selectedProductModal.discountPrice && (
                    <span className="font-body text-body-sm line-through text-dark-on-surface-variant tabular-nums">
                      {formatToman(selectedProductModal.price)}
                    </span>
                  )}
                  <span className="font-headline text-headline-md font-black text-dark-on-surface tabular-nums">
                    {formatToman(selectedProductModal.discountPrice ?? selectedProductModal.price)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => {
                      addToCart(selectedProductModal.id, false);
                      setSelectedProductModal(null);
                    }}
                    className="px-gutter-md py-2 rounded-full border border-dark-outline-variant font-label text-label-md font-bold text-dark-on-surface hover:border-dark-on-surface cursor-pointer"
                  >
                    افزودن به سبد خرید
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedProductModal.id;
                      setSelectedProductModal(null);
                      openCheckoutForProduct(id);
                    }}
                    className="px-gutter-lg py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-black hover:bg-dark-primary cursor-pointer"
                  >
                    خرید قالب و تسویه حساب
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
