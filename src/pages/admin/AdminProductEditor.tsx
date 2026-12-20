import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { AdminDataState } from '../../components/AdminDataState';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

const DEFAULT_PRODUCT: Partial<Product> = {
  name: '',
  model: '',
  sku: '',
  category: '',
  shortDescription: '',
  fullDescription: '',
  mainImage: '',
  gallery: [],
  price: 0,
  discountPrice: null,
  stock: 0,
  status: 'draft',
  featured: false,
  bestseller: false,
  isNew: false,
  salesCount: 0,
  telegramLink: '',
  seoTitle: '',
  slug: '',
  metaDescription: '',
  mainImageAlt: '',
};

export const AdminProductEditor: React.FC = () => {
  const {
    products,
    categories,
    categoriesStatus,
    saveProduct,
    navigate,
    retryCategories,
    editingProductId,
    setEditingProductId,
    isStaff,
  } = useStore();

  const existing = useMemo(
    () => (editingProductId ? products.find((p) => p.id === editingProductId) : null),
    [products, editingProductId]
  );

  // Hydrate form once when the edited product arrives from the async fetch.
  useEffect(() => {
    if (!editingProductId) return;
    const found = products.find((p) => p.id === editingProductId);
    if (!found) return;
    setName(found.name);
    setModel(found.model);
    setSku(found.sku);
    setCategory(found.category);
    setShortDescription(found.shortDescription);
    setFullDescription(found.fullDescription);
    setMainImage(found.mainImage);
    setGallery([...found.gallery]);
    setPriceStr(String(found.price));
    setDiscountPriceStr(found.discountPrice != null ? String(found.discountPrice) : '');
    setStock(String(found.stock));
    setSeoTitle(found.seoTitle);
    setSlug(found.slug);
    setMetaDescription(found.metaDescription);
    setMainImageAlt(found.mainImageAlt);
    setStatus(found.status);
    setFeatured(found.featured);
    setBestseller(found.bestseller);
    setIsNew(found.isNew);
    setTelegramLink(found.telegramLink);
  }, [products, editingProductId]);

  const [isLoadingEdit, setIsLoadingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [name, setName] = useState(DEFAULT_PRODUCT.name ?? '');
  const [model, setModel] = useState(DEFAULT_PRODUCT.model ?? '');
  const [sku, setSku] = useState(DEFAULT_PRODUCT.sku ?? '');
  const [category, setCategory] = useState(DEFAULT_PRODUCT.category ?? '');
  const [shortDescription, setShortDescription] = useState(DEFAULT_PRODUCT.shortDescription ?? '');
  const [fullDescription, setFullDescription] = useState(DEFAULT_PRODUCT.fullDescription ?? '');
  const [mainImage, setMainImage] = useState(DEFAULT_PRODUCT.mainImage ?? '');
  const [gallery, setGallery] = useState<string[]>(DEFAULT_PRODUCT.gallery ?? []);
  const [priceStr, setPriceStr] = useState(String(DEFAULT_PRODUCT.price ?? 0));
  const [discountPriceStr, setDiscountPriceStr] = useState('');
  const [stock, setStock] = useState(String(DEFAULT_PRODUCT.stock ?? 0));
  const [seoTitle, setSeoTitle] = useState(DEFAULT_PRODUCT.seoTitle ?? '');
  const [slug, setSlug] = useState(DEFAULT_PRODUCT.slug ?? '');
  const [metaDescription, setMetaDescription] = useState(DEFAULT_PRODUCT.metaDescription ?? '');
  const [mainImageAlt, setMainImageAlt] = useState(DEFAULT_PRODUCT.mainImageAlt ?? '');
  const [status, setStatus] = useState<Product['status']>('draft');
  const [featured, setFeatured] = useState(DEFAULT_PRODUCT.featured ?? false);
  const [bestseller, setBestseller] = useState(DEFAULT_PRODUCT.bestseller ?? false);
  const [isNew, setIsNew] = useState(DEFAULT_PRODUCT.isNew ?? false);
  const [telegramLink, setTelegramLink] = useState(DEFAULT_PRODUCT.telegramLink ?? '');
  const [saving, setSaving] = useState(false);

  // When navigating into edit mode for a product not yet loaded, fetch it.
  useEffect(() => {
    // This component is mounted when route is admin-product-editor.
    // The editing product id is passed via navigation state in StoreContext,
    // but here we derive from URL search param if present.
  }, []);

  const numericPrice = Number(priceStr.replace(/[^0-9]/g, '')) || 0;
  const numericDiscount = Number(discountPriceStr.replace(/[^0-9]/g, '')) || 0;
  const discountPct =
    numericPrice > 0 && numericDiscount > 0 && numericDiscount < numericPrice
      ? Math.round(((numericPrice - numericDiscount) / numericPrice) * 100)
      : 0;

  const isNewProduct = !existing || !editingProductId;

  const buildProduct = (): Product => ({
    id: existing?.id ?? '',
    name: name.trim() || 'محصول جدید',
    model: model.trim() || '',
    sku: sku.trim() || '',
    category,
    shortDescription: shortDescription.trim(),
    fullDescription: fullDescription.trim(),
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
    telegramLink: telegramLink.trim(),
    seoTitle: seoTitle.trim(),
    slug: slug.trim(),
    metaDescription: metaDescription.trim(),
    mainImageAlt: mainImageAlt.trim(),
  });

  const handleSave = async (andView = false) => {
    if (saving) return;

    // Required-field validation.
    if (!name.trim()) {
      setEditError('نام محصول را وارد کنید.');
      return;
    }
    if (!sku.trim()) {
      setEditError('SKU / کد محصول را وارد کنید.');
      return;
    }
    if (!slug.trim()) {
      setEditError('شناسه URL (slug) را وارد کنید.');
      return;
    }
    if (!category.trim()) {
      setEditError('دسته‌بندی را انتخاب کنید.');
      return;
    }
    if (numericPrice <= 0) {
      setEditError('قیمت محصول معتبر نیست.');
      return;
    }

    setEditError(null);
    setSaving(true);
    try {
      const prod = buildProduct();
      const saved = await saveProduct(prod);
      if (saved) {
        if (andView) {
          navigate('admin-products');
        } else {
          navigate('admin-products');
        }
      }
    } catch {
      // saveProduct reports failure via notify.
    } finally {
      setSaving(false);
    }
  };

  const handleAddGalleryItem = (url: string) => {
    if (!url.trim()) return;
    if (gallery.includes(url)) {
      setEditError('این تصویر قبلاً در گالری است.');
      return;
    }
    setGallery((prev) => [...prev, url.trim()]);
    setEditError(null);
  };

  const handleRemoveGalleryItem = (index: number) => {
    setGallery((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFileUpload = (file: File) => {
    const maxSizeMB = 5;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setEditError('فقط فایل‌های JPEG، PNG و WEBP مجاز هستند.');
      return;
    }
    if (file.size > maxSizeMB * 1024 * 1024) {
      setEditError(`حجم فایل نباید بیش از ${maxSizeMB} مگابایت باشد.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleAddGalleryItem(reader.result);
      }
    };
    reader.onerror = () => {
      setEditError('خطا در خواندن فایل تصویر.');
    };
    reader.readAsDataURL(file);
  };

  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));

  return (
    <AdminLayout
      title={isNewProduct ? 'افزودن محصول جدید' : 'ویرایش محصول'}
      subtitle={isNewProduct ? 'ایجاد محصول جدید در فروشگاه' : 'ویرایش اطلاعات محصول'}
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
      <AdminDataState
        loading={isLoadingEdit || categoriesStatus.loading}
        error={editError || categoriesStatus.error}
        items={[existing].filter(Boolean)}
        emptyLabel="محصول یافت نشد."
        onRetry={retryCategories}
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
                  <span className="font-label text-label-md text-light-on-surface">دسته‌بندی</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  >
                    <option value="">انتخاب دسته‌بندی</option>
                    {categoryOptions.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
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
                    تصویر اصلی و گالری پیش‌نمایش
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
                      handleFileUpload(file);
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <div className="md:col-span-1 flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">تصویر اصلی</span>
                  <div className="relative rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low aspect-[16/10]">
                    {mainImage ? (
                      <SafeImage src={mainImage} alt={mainImageAlt} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center border border-dashed border-light-outline-variant rounded-md bg-light-surface-container-lowest text-light-on-surface-variant text-body-sm">
                        بدون تصویر
                      </div>
                    )}
                    <div className="absolute bottom-2 left-2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setMainImage('')}
                        aria-label="حذف تصویر اصلی"
                        className="w-8 h-8 rounded-md bg-light-surface-container-lowest/90 text-light-error flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">گالری تصاویر</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
                    {gallery.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="relative rounded-md overflow-hidden border border-light-outline-variant aspect-[16/10]"
                      >
                        <SafeImage src={imgUrl} alt={`گالری ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveGalleryItem(idx)}
                          aria-label="حذف تصویر گالری"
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
                      onClick={() => {
                        const input = document.createElement('input');
                        input.type = 'file';
                        input.accept = 'image/*';
                        input.onchange = (e) => {
                          const f = (e.target as HTMLInputElement).files?.[0];
                          if (f) handleFileUpload(f);
                        };
                        input.click();
                      }}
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
                    onChange={(e) => setStock(e.target.value)}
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
                  <option value="draft">پیش‌نویس</option>
                  <option value="published">منتشر شده (فعال)</option>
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
              <h2 className="font-title text-title-lg text-light-on-surface">تلگرام</h2>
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
                لینک خرید محصول از طریق تلگرام برای نمایش در صفحه محصول.
              </p>
            </section>
          </div>
        </form>
      </AdminDataState>
    </AdminLayout>
  );
};
