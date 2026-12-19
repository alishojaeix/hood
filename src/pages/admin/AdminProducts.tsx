import React, { useMemo, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const AdminProducts: React.FC = () => {
  const {
    products,
    categories,
    navigate,
    setEditingProductId,
    deleteProduct,
    toggleProductSelected,
    toggleAllProductsSelected,
    applyBulkProductAction,
    notify,
  } = useStore();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortFilter, setSortFilter] = useState('newest');
  const [bulkAction, setBulkAction] = useState<'' | 'publish' | 'draft' | 'delete'>('');
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products.filter((p) => {
      const matchesSearch =
        !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.model.toLowerCase().includes(q);
      const matchesCat = catFilter === 'all' || p.category === catFilter;
      const matchesStock =
        stockFilter === 'all' ||
        (stockFilter === 'in_stock' && p.stock > 3) ||
        (stockFilter === 'low' && p.stock > 0 && p.stock <= 3) ||
        (stockFilter === 'out' && p.stock === 0);
      const matchesStatus =
        sortFilter === 'published'
          ? p.status === 'published'
          : sortFilter === 'draft'
          ? p.status === 'draft'
          : true;
      return matchesSearch && matchesCat && matchesStock && matchesStatus;
    });

    if (sortFilter === 'price_asc') {
      list = [...list].sort((a, b) => (a.discountPrice ?? a.price) - (b.discountPrice ?? b.price));
    }
    return list;
  }, [products, search, catFilter, stockFilter, sortFilter]);

  const selectedCount = products.filter((p) => p.selected).length;
  const allSelected = products.length > 0 && selectedCount === products.length;

  const handleBulkApply = async () => {
    if (!bulkAction || selectedCount === 0) {
      notify('حداقل یک محصول و یک عملیات گروهی را انتخاب کنید.', 'info');
      return;
    }
    if (bulkBusy) return;
    setBulkBusy(true);
    try {
      await applyBulkProductAction(bulkAction);
      notify('عملیات گروهی با موفقیت اعمال شد.', 'success');
      setBulkAction('');
    } catch (err: any) {
      notify(err?.message || 'خطا در اجرای عملیات گروهی', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (deletingId) return;
    setDeletingId(product.id);
    try {
      await deleteProduct(product.id);
      // deleteProduct reports success/error via notify.
    } catch {
      // Error already notified by deleteProduct.
    } finally {
      setDeletingId(null);
    }
  };

  const renderStatusPill = (product: Product) => {
    if (product.stock <= 3 && product.stock > 0) {
      return (
        <span className="px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md whitespace-nowrap">
          کم‌موجود
        </span>
      );
    }
    if (product.status === 'published') {
      return (
        <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md whitespace-nowrap">
          منتشر شده
        </span>
      );
    }
    if (product.status === 'draft') {
      return (
        <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
          پیش‌نویس
        </span>
      );
    }
    return (
      <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md whitespace-nowrap">
        ناموجود
      </span>
    );
  };

  return (
    <AdminLayout
      title="مدیریت محصولات"
      subtitle={`${toPersianDigits(products.length)} قالب و پروژه ثبت‌شده در فروشگاه`}
      headerActions={
        <button
          type="button"
          onClick={() => {
            setEditingProductId(null);
            navigate('admin-product-editor');
          }}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            add
          </span>
          <span>افزودن محصول</span>
        </button>
      }
    >
      {/* Filters + Search + Sorting + Bulk Actions */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-sm">
          <label className="relative flex items-center lg:col-span-2">
            <span
              className="material-symbols-outlined absolute right-3 text-title-lg text-light-on-surface-variant pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی نام قالب یا SKU..."
              className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest pr-10 pl-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
            />
          </label>
          <select
            aria-label="فیلتر دسته‌بندی"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
          >
            <option value="all">همه دسته‌ها</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="فیلتر موجودی"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
          >
            <option value="all">همه موجودی‌ها</option>
            <option value="in_stock">موجود</option>
            <option value="low">کم‌موجود</option>
            <option value="out">ناموجود</option>
          </select>
          <select
            aria-label="فیلتر وضعیت و مرتب‌سازی"
            value={sortFilter}
            onChange={(e) => setSortFilter(e.target.value)}
            className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
          >
            <option value="newest">مرتب‌سازی: جدیدترین</option>
            <option value="published">وضعیت: منتشر شده</option>
            <option value="draft">وضعیت: پیش‌نویس</option>
            <option value="price_asc">قیمت: کم به زیاد</option>
          </select>
        </div>

        {/* Bulk Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
          <div className="flex items-center gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
              {toPersianDigits(selectedCount)} مورد انتخاب شده
            </span>
            <select
              aria-label="عملیات گروهی"
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value as '' | 'publish' | 'draft' | 'delete')}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-1 font-label text-label-md text-light-on-surface"
            >
              <option value="">عملیات گروهی (Bulk Actions)</option>
              <option value="publish">انتشار موارد انتخابی</option>
              <option value="draft">تغییر به پیش‌نویس</option>
              <option value="delete">حذف گروهی</option>
            </select>
            <button
              type="button"
              onClick={() => {
                void handleBulkApply();
              }}
              disabled={bulkBusy}
              className="px-gutter-md py-1 rounded-md bg-light-surface-container-high font-label text-label-md text-light-on-surface hover:bg-light-surface-container-highest cursor-pointer disabled:opacity-50"
            >
              {bulkBusy ? 'در حال اعمال...' : 'اعمال'}
            </button>
          </div>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            نمایش ۱ تا {toPersianDigits(filtered.length)} از {toPersianDigits(products.length)} محصول
          </span>
        </div>
      </section>

      {/* Desktop Table */}
      <section className="hidden md:block bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="w-12 px-gutter-md py-gutter-sm">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => toggleAllProductsSelected(e.target.checked)}
                    aria-label="انتخاب همه"
                    className="rounded-sm border-light-outline text-light-primary"
                  />
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  تصویر
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  نام
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  دسته
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  قیمت
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  تخفیف
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  موجودی
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  وضعیت
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  عملیات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.map((product) => {
                const discountPct =
                  product.discountPrice && product.price > 0
                    ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
                    : 0;
                const displayPrice = product.discountPrice ?? product.price;
                return (
                  <tr key={product.id} className="hover:bg-light-surface-container-low">
                    <td className="px-gutter-md py-gutter-md">
                      <input
                        type="checkbox"
                        checked={Boolean(product.selected)}
                        onChange={() => toggleProductSelected(product.id)}
                        aria-label={`انتخاب ${product.name}`}
                        className="rounded-sm border-light-outline text-light-primary"
                      />
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <SafeImage
                        src={product.mainImage}
                        alt={product.name}
                        fallbackLabel={product.model}
                        className="w-14 h-10 rounded-sm object-cover border border-light-outline-variant"
                      />
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col">
                        <span className="font-label text-label-lg text-light-on-surface">{product.name}</span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">{product.sku}</span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface">
                      {product.category}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums">
                      {formatToman(displayPrice)}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {discountPct > 0 ? (
                        <span className="font-label text-label-md text-success tabular-nums">
                          {toPersianDigits(discountPct)}٪
                        </span>
                      ) : (
                        <span className="font-body text-body-sm text-light-on-surface-variant">—</span>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md tabular-nums">
                      {product.stock <= 3 ? (
                        <span className="font-label text-label-md text-warning">
                          {toPersianDigits(product.stock)} (کم‌موجود)
                        </span>
                      ) : (
                        toPersianDigits(product.stock)
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md">{renderStatusPill(product)}</td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProductId(product.id);
                            navigate('admin-product-editor');
                          }}
                          aria-label="ویرایش"
                          className="w-8 h-8 rounded-md hover:bg-light-surface-container flex items-center justify-center text-light-on-surface cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewProduct(product)}
                          aria-label="مشاهده"
                          className="w-8 h-8 rounded-md hover:bg-light-surface-container flex items-center justify-center text-light-on-surface-variant cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            visibility
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDelete(product);
                          }}
                          disabled={deletingId === product.id}
                          aria-label="حذف"
                          className="w-8 h-8 rounded-md hover:bg-light-error-container/50 flex items-center justify-center text-light-error cursor-pointer disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile Card List */}
      <section className="md:hidden flex flex-col gap-gutter-sm" aria-label="لیست محصولات موبایل">
        {filtered.map((product) => (
          <article
            key={product.id}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <SafeImage
                src={product.mainImage}
                alt={product.name}
                fallbackLabel={product.model}
                className="w-16 h-12 rounded-sm object-cover border border-light-outline-variant"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-label text-label-lg text-light-on-surface truncate">{product.name}</h3>
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {formatToman(product.discountPrice ?? product.price)} • موجودی: {toPersianDigits(product.stock)}
                </span>
              </div>
              {renderStatusPill(product)}
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setEditingProductId(product.id);
                  navigate('admin-product-editor');
                }}
                className="font-label text-label-md text-light-on-surface cursor-pointer"
              >
                ویرایش
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleDelete(product);
                }}
                disabled={deletingId === product.id}
                className="font-label text-label-md text-light-error cursor-pointer disabled:opacity-50"
              >
                {deletingId === product.id ? 'در حال حذف...' : 'حذف'}
              </button>
            </div>
          </article>
        ))}
      </section>

      {/* Product Preview Modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-50 bg-light-scrim/40 flex items-center justify-center p-gutter-md"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-lg p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">{previewProduct.name}</h2>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                aria-label="بستن"
                className="w-8 h-8 rounded-md hover:bg-light-surface-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <SafeImage
              src={previewProduct.mainImage}
              alt={previewProduct.name}
              className="w-full aspect-[16/10] rounded-md object-cover border border-light-outline-variant"
            />
            <p className="font-body text-body-md text-light-on-surface-variant">{previewProduct.fullDescription}</p>
            <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant">
              <span className="font-headline text-headline-md tabular-nums">
                {formatToman(previewProduct.discountPrice ?? previewProduct.price)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingProductId(previewProduct.id);
                  setPreviewProduct(null);
                  navigate('admin-product-editor');
                }}
                className="px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
              >
                ویرایش محصول
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
