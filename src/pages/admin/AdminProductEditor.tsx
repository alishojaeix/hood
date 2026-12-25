import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { useStore } from '../../context/StoreContext';
import { Product, ProductMedia, ProductMediaType } from '../../types';
import { productApi, productMediaApi } from '../../services/api';
import { toFriendlyPersianMessage } from '../../utils/apiErrors';
import { ProductMediaManager } from '../../components/admin/ProductMediaManager';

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
  livePreviewUrl: '',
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
    refreshProducts,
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
    applyProductToForm(found);
  }, [products, editingProductId]);

  const applyProductToForm = (found: Product) => {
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
    setLivePreviewUrl(found.livePreviewUrl ?? '');
    setStatus(found.status);
    setFeatured(found.featured);
    setBestseller(found.bestseller);
    setIsNew(found.isNew);
    setTelegramLink(found.telegramLink);
  };

  // Deep-link / refresh in edit mode: fetch the product when it is not in the
  // already-loaded page of products.
  useEffect(() => {
    if (!editingProductId) return;
    if (products.some((p) => p.id === editingProductId)) return;
    let cancelled = false;
    setIsLoadingEdit(true);
    setEditError(null);
    productApi
      .getById(editingProductId)
      .then((res) => {
        if (cancelled) return;
        if (res.data) applyProductToForm(res.data);
        else setEditError('محصول یافت نشد.');
      })
      .catch((err) => {
        if (cancelled) return;
        setEditError(toFriendlyPersianMessage(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingEdit(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProductId, products]);

  const [isLoadingEdit, setIsLoadingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Files staged locally for a not-yet-created product (multi-part flow).
  const [pendingFiles, setPendingFiles] = useState<Partial<Record<ProductMediaType, File[]>>>({});
  // Media already attached (only relevant after creation or in edit mode).
  const [media, setMedia] = useState<ProductMedia[]>([]);
  const [savedId, setSavedId] = useState<string | null>(editingProductId);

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
  const [livePreviewUrl, setLivePreviewUrl] = useState(DEFAULT_PRODUCT.livePreviewUrl ?? '');
  const [status, setStatus] = useState<Product['status']>('draft');
  const [featured, setFeatured] = useState(DEFAULT_PRODUCT.featured ?? false);
  const [bestseller, setBestseller] = useState(DEFAULT_PRODUCT.bestseller ?? false);
  const [isNew, setIsNew] = useState(DEFAULT_PRODUCT.isNew ?? false);
  const [telegramLink, setTelegramLink] = useState(DEFAULT_PRODUCT.telegramLink ?? '');
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // When navigating into edit mode for a product not yet loaded, fetch it.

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
    livePreviewUrl: livePreviewUrl.trim(),
  });

  const handleStageFile = (type: ProductMediaType, file: File | null, removeIndex?: number) => {
    setPendingFiles((prev) => {
      const next = { ...prev };
      const list = [...(next[type] ?? [])];
      if (file) {
        if (typeof removeIndex === 'number' && removeIndex >= 0) list[removeIndex] = file;
        else list.push(file);
      } else if (typeof removeIndex === 'number' && removeIndex >= 0) {
        list.splice(removeIndex, 1);
      } else {
        list.length = 0;
      }
      if (list.length === 0) delete next[type];
      else next[type] = list;
      return next;
    });
  };

  const uploadPendingMedia = async (productId: string): Promise<string | null> => {
    for (const [type, files] of Object.entries(pendingFiles) as [ProductMediaType, File[]][]) {
      for (const file of files ?? []) {
        try {
          await productMediaApi.upload(productId, type, file);
        } catch (err) {
          return `بارگذاری فایل «${file.name}» ناموفق بود: ${toFriendlyPersianMessage(err)}`;
        }
      }
    }
    return null;
  };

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
    setFieldErrors({});
    setSaving(true);
    try {
      const prod = buildProduct();
      // Images are owned by the product media manager (product_media rows are
      // mirrored into main_image_url / product_images server-side). Omitting
      // these legacy fields keeps existing manually-entered image URLs intact
      // and prevents the save from overwriting media-managed galleries.
      const {
        mainImage: _mainImage,
        gallery: _gallery,
        ...productFields
      } = prod;
      const saved = await saveProduct(productFields as Product);
      if (!saved) return;
      setSavedId(saved.id);

      // Persist any media staged for a product that did not exist when picked.
      const mediaError = await uploadPendingMedia(saved.id);
      if (mediaError) setEditError(mediaError);
      setPendingFiles({});
      await refreshProducts();
      if (!mediaError) navigate('admin-products');
      void andView;
    } catch (err) {
      // saveProduct already surfaces a toast; mirror it inline so the error is
      // visible next to the form fields instead of being buried.
      const friendly = toFriendlyPersianMessage(err);
      setEditError(friendly);
      const next: Record<string, string> = {};
      for (const fe of (err as any)?.fields ?? []) next[fe.field] = fe.message;
      setFieldErrors(next);
    } finally {
      setSaving(false);
    }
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
      {/* New products always render an empty, usable form. In edit mode only the
          initial load of the selected product can block the form. */}
      {(isLoadingEdit || categoriesStatus.loading) && isNewProduct ? (
        <div className="flex items-center justify-center gap-gutter-sm py-gutter-xl text-light-on-surface-variant font-label text-label-md">
          <span className="material-symbols-outlined animate-pulse" aria-hidden="true">
            hourglass_empty
          </span>
          در حال بارگذاری اطلاعات محصول…
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave(false);
          }}
          className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg items-start"
        >
          {(editError || categoriesStatus.error) && (
            <div
              role="alert"
              className="xl:col-span-3 flex items-start gap-gutter-sm rounded-md border border-light-error-container bg-light-error-container/40 px-gutter-md py-gutter-sm text-light-on-error-container font-body text-body-sm"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                error
              </span>
              <span>{editError || categoriesStatus.error}</span>
            </div>
          )}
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
                    {fieldErrors.name && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.name}
                      </span>
                    )}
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
                    {fieldErrors.category && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.category}
                      </span>
                    )}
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

            {/* Product media: images, demo video, PDF manual, template ZIP */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">رسانه‌های محصول</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تصویر اصلی، تصاویر پیش‌نمایش، ویدیوی معرفی، فایل PDF راهنما و فایل ZIP قالب
                </p>
              </div>
              <ProductMediaManager
                productId={savedId ?? existing?.id ?? ''}
                staged={!savedId && !existing?.id}
                pendingFiles={pendingFiles}
                onStageFile={handleStageFile}
                onMediaChange={setMedia}
              />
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
                    {fieldErrors.price && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.price}
                      </span>
                    )}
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
                    {fieldErrors.discountPrice && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.discountPrice}
                      </span>
                    )}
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
                    {fieldErrors.stock && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.stock}
                      </span>
                    )}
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
                    {fieldErrors.sku && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.sku}
                      </span>
                    )}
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
                    {fieldErrors.slug && (
                      <span className="font-body text-body-sm text-light-error mt-gutter-xs">
                        {fieldErrors.slug}
                      </span>
                    )}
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
                <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                  <span className="font-label text-label-md text-light-on-surface">لینک پیش‌نمایش زنده (اختیاری)</span>
                  <input
                    type="url"
                    dir="ltr"
                    value={livePreviewUrl}
                    onChange={(e) => setLivePreviewUrl(e.target.value)}
                    className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface"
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
      )}
    </AdminLayout>
  );
};
