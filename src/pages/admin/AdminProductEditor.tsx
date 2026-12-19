import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { IMAGES } from '../../data/seedData';
import { Product } from '../../types';

export const AdminProductEditor: React.FC = () => {
  const { products, editingProductId, saveProduct, navigate, openCheckoutForProduct, notify } = useStore();

  const existing = useMemo(
    () => (editingProductId ? products.find((p) => p.id === editingProductId) : null),
    [products, editingProductId]
  );

  const [name, setName] = useState(existing?.name ?? 'قالب فروشگاهی مینیمال آلیمُدز پرو');
  const [model, setModel] = useState(existing?.model ?? 'ALM-STUDIO-V2');
  const [category, setCategory] = useState(existing?.category ?? 'work');
  const [shortDescription, setShortDescription] = useState(
    existing?.shortDescription ?? 'قالب اختصاصی Next.js و Tailwind با الهام از طراحی اپل، مناسب برندهای مدرن و استودیوها.'
  );
  const [fullDescription, setFullDescription] = useState(
    existing?.fullDescription ??
      'این قالب با تمرکز بر سرعت بارگذاری بالا، تایپوگرافی دقیق فارسی (Vazir) و ساختار تمام‌صفحه طراحی شده است. شامل صفحات فروشگاه، جزئیات محصول، سبد خرید و پنل کاربری آماده اتصال به درگاه بانکی.'
  );
  const [mainImage, setMainImage] = useState(existing?.mainImage ?? IMAGES.minimalStudio);
  const [gallery, setGallery] = useState<string[]>(
    existing?.gallery ?? [IMAGES.ecommerceMono, IMAGES.portfolioDark]
  );
  const [priceStr, setPriceStr] = useState(String(existing?.price ?? 5900000));
  const [discountPriceStr, setDiscountPriceStr] = useState(
    existing ? (existing.discountPrice != null ? String(existing.discountPrice) : '') : '4900000'
  );
  const [stock, setStock] = useState(existing?.stock ?? 25);
  const [sku, setSku] = useState(existing?.sku ?? 'ALM-TPL-008');
  const [seoTitle, setSeoTitle] = useState(existing?.seoTitle ?? 'خرید قالب فروشگاهی مینیمال آلیمُدز | ALIMODES');
  const [slug, setSlug] = useState(existing?.slug ?? 'minimal-studio-pro-template');
  const [metaDescription, setMetaDescription] = useState(
    existing?.metaDescription ??
      'قالب فروشگاهی حرفه‌ای با طراحی الهام‌گرفته از اپل، فونت فارسی وزیر و سرعت لود فوق‌العاده در ALIMODES.'
  );
  const [mainImageAlt, setMainImageAlt] = useState(
    existing?.mainImageAlt ?? 'پیش‌نمایش قالب فروشگاهی مینیمال آلیمُدز روی مک‌بوک پرو'
  );
  const [status, setStatus] = useState<Product['status']>(existing?.status ?? 'published');
  const [featured, setFeatured] = useState(existing?.featured ?? true);
  const [bestseller, setBestseller] = useState(existing?.bestseller ?? true);
  const [isNew, setIsNew] = useState(existing?.isNew ?? false);
  const [telegramLink, setTelegramLink] = useState(existing?.telegramLink ?? 'https://t.me/Alishojaeix');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadedProductIdRef = useRef<string | null>(null);

  // Hydrate the form once when the edited product arrives from the async fetch.
  useEffect(() => {
    if (!existing || loadedProductIdRef.current === existing.id) return;
    loadedProductIdRef.current = existing.id;
    setName(existing.name);
    setModel(existing.model);
    setCategory(existing.category);
    setShortDescription(existing.shortDescription);
    setFullDescription(existing.fullDescription);
    setMainImage(existing.mainImage);
    setGallery(existing.gallery);
    setPriceStr(String(existing.price));
    setDiscountPriceStr(existing.discountPrice != null ? String(existing.discountPrice) : '');
    setStock(existing.stock);
    setSku(existing.sku);
    setSeoTitle(existing.seoTitle);
    setSlug(existing.slug);
    setMetaDescription(existing.metaDescription);
    setMainImageAlt(existing.mainImageAlt);
    setStatus(existing.status);
    setFeatured(existing.featured);
    setBestseller(existing.bestseller);
    setIsNew(existing.isNew);
    setTelegramLink(existing.telegramLink);
  }, [existing]);

  const numericPrice = Number(priceStr.replace(/[^0-9]/g, '')) || 0;
  const numericDiscount = Number(discountPriceStr.replace(/[^0-9]/g, '')) || 0;
  const discountPct =
    numericPrice > 0 && numericDiscount > 0 && numericDiscount < numericPrice
      ? Math.round(((numericPrice - numericDiscount) / numericPrice) * 100)
      : 0;

  const buildProduct = (): Product => ({
    id: existing?.id ?? `prod-${Date.now()}`,
    name: name.trim() || 'محصول جدید',
    model: model.trim() || 'ALM-NEW',
    sku: sku.trim() || 'ALM-TPL-NEW',
    category,
    shortDescription,
    fullDescription,
    mainImage,
    gallery,
    price: numericPrice,
    discountPrice: numericDiscount > 0 ? numericDiscount : null,
    stock: Number(stock) || 0,
    status,
    featured,
    bestseller,
    isNew,
    salesCount: existing?.salesCount ?? 0,
    telegramLink,
    seoTitle,
    slug,
    metaDescription,
    mainImageAlt,
  });

  const handleSave = async (andView = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const prod = buildProduct();
      const saved = await saveProduct(prod);
      if (andView) {
        openCheckoutForProduct(saved.id);
      } else {
        navigate('admin-products');
      }
    } catch {
      // saveProduct already reports the failure via notify.
    } finally {
      setSaving(false);
    }
  };

  const handleSwapGallery = (idx: number) => {
    if (gallery.length < 2) return;
    const next = [...gallery];
    const targetIdx = (idx + 1) % next.length;
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setGallery(next);
  };

  const handleAddGalleryItem = () => {
    const candidates = [IMAGES.minimalStudio, IMAGES.ecommerceMono, IMAGES.portfolioDark];
    const pick = candidates[gallery.length % candidates.length];
    setGallery((prev) => [...prev, pick]);
    notify('تصویر جدید به گالری اضافه شد.', 'info');
  };

  return (
    <AdminLayout
      title="افزودن / ویرایش محصول"
      subtitle="تغییرات قیمت و موجودی مستقیماً کاتالوگ فروشگاه را به‌روزرسانی می‌کند"
      backRoute="admin-products"
      headerActions={
        <>
          <button
            type="button"
            onClick={() => navigate('admin-products')}
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low cursor-pointer"
          >
            لغو
          </button>
          <button
            type="button"
            onClick={() => {
              void handleSave(true);
            }}
            disabled={saving}
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low hidden sm:inline-flex cursor-pointer disabled:opacity-50"
          >
            ذخیره و مشاهده
          </button>
          <button
            type="button"
            onClick={() => {
              void handleSave(false);
            }}
            disabled={saving}
            className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer disabled:opacity-50"
          >
            {saving ? 'در حال ذخیره...' : 'ذخیره'}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave(false);
        }}
        className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg items-start"
      >
        {/* Right Column (2/3) */}
        <div className="xl:col-span-2 flex flex-col gap-gutter-lg">
          {/* Basic Info */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">اطلاعات پایه محصول</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">نام محصول</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">مدل</span>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">دسته</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                >
                  <option value="work">work</option>
                  <option value="قالب‌های فروشگاهی">قالب‌های فروشگاهی</option>
                  <option value="پورتفولیو و آژانس">پورتفولیو و آژانس</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">توضیح کوتاه</span>
                <input
                  type="text"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">توضیح کامل</span>
                <textarea
                  rows={4}
                  value={fullDescription}
                  onChange={(e) => setFullDescription(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </label>
            </div>
          </section>

          {/* Product Images */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">تصاویر محصول</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تصویر اصلی، گالری پیش‌نمایش، مرتب‌سازی و حذف
                </p>
              </div>
              <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low cursor-pointer">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  upload
                </span>
                <span>آپلود تصویر</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setMainImage(reader.result);
                        notify('تصویر اصلی محصول به‌روزرسانی شد.', 'success');
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <div className="md:col-span-1 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">تصویر اصلی (Main Image)</span>
                <div className="relative rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low aspect-[16/10]">
                  <SafeImage
                    src={mainImage}
                    alt={mainImageAlt}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      aria-label="پیش‌نمایش"
                      className="w-8 h-8 rounded-md bg-light-surface-container-lowest/90 text-light-on-surface flex items-center justify-center border border-light-outline-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        visibility
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMainImage('')}
                      aria-label="حذف تصویر"
                      className="w-8 h-8 rounded-md bg-light-surface-container-lowest/90 text-light-error flex items-center justify-center border border-light-outline-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">گالری تصاویر (Gallery &amp; Reorder)</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
                  {gallery.map((imgUrl, idx) => (
                    <div
                      key={`${imgUrl}-${idx}`}
                      className="relative rounded-md overflow-hidden border border-light-outline-variant aspect-[16/10]"
                    >
                      <SafeImage src={imgUrl} alt={`گالری ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleSwapGallery(idx)}
                        title="جابجایی ترتیب"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-sm bg-light-primary/80 text-light-on-primary flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                          drag_indicator
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGallery((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="حذف"
                        className="absolute bottom-1.5 left-1.5 w-6 h-6 rounded-sm bg-light-surface-container-lowest/90 text-light-error flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={handleAddGalleryItem}
                    className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low aspect-[16/10] flex flex-col items-center justify-center gap-1 text-light-on-surface-variant hover:border-light-primary hover:text-light-on-surface cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span className="font-label text-label-sm">افزودن به گالری</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Pricing & Stock */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">قیمت‌گذاری و موجودی</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">قیمت (تومان)</span>
                <input
                  type="text"
                  dir="ltr"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-body-md text-light-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">قیمت تخفیف (تومان)</span>
                <input
                  type="text"
                  dir="ltr"
                  value={discountPriceStr}
                  onChange={(e) => setDiscountPriceStr(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-body-md text-light-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">درصد تخفیف</span>
                <input
                  type="text"
                  dir="ltr"
                  value={`${discountPct}%`}
                  readOnly
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm font-mono text-body-md text-light-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">موجودی</span>
                <input
                  type="number"
                  value={stock}
                  onChange={(e) => setStock(Number(e.target.value))}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">SKU / کد محصول</span>
                <input
                  type="text"
                  dir="ltr"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface"
                />
              </label>
            </div>
          </section>

          {/* Product SEO */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">تنظیمات SEO محصول</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">SEO Title</span>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Slug</span>
                <input
                  type="text"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">Meta Description</span>
                <textarea
                  rows={2}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">Alt Text تصویر اصلی</span>
                <input
                  type="text"
                  value={mainImageAlt}
                  onChange={(e) => setMainImageAlt(e.target.value)}
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </label>
            </div>
          </section>
        </div>

        {/* Left Column (1/3) */}
        <div className="flex flex-col gap-gutter-lg">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">وضعیت انتشار</h2>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">وضعیت</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Product['status'])}
                className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
              >
                <option value="published">منتشر شده (فعال)</option>
                <option value="draft">پیش‌نویس</option>
                <option value="out_of_stock">ناموجود</option>
              </select>
            </label>

            <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface">محصول ویژه</span>
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="rounded-sm border-light-outline text-light-primary"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface">پرفروش</span>
                <input
                  type="checkbox"
                  checked={bestseller}
                  onChange={(e) => setBestseller(e.target.checked)}
                  className="rounded-sm border-light-outline text-light-primary"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface">محصول جدید</span>
                <input
                  type="checkbox"
                  checked={isNew}
                  onChange={(e) => setIsNew(e.target.checked)}
                  className="rounded-sm border-light-outline text-light-primary"
                />
              </label>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">خرید مستقیم تلگرام</h2>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">لینک خرید تلگرام</span>
              <input
                type="url"
                dir="ltr"
                value={telegramLink}
                onChange={(e) => setTelegramLink(e.target.value)}
                className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface"
              />
            </label>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              در صورت خالی بودن، از لینک پیش‌فرض فروشگاه (@Alishojaeix) استفاده می‌شود.
            </p>
          </section>
        </div>
      </form>

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          onClick={() => setPreviewOpen(false)}
        >
          <div className="max-w-xl w-full bg-light-surface-container-lowest rounded-lg p-gutter-md border border-light-outline-variant">
            <SafeImage src={mainImage} alt={mainImageAlt} className="w-full aspect-[16/10] object-cover rounded-md" />
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
