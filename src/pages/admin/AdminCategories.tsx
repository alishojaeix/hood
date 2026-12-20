import React, { useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { AdminDataState, AdminStatusBanner } from '../../components/AdminDataState';
import { useStore } from '../../context/StoreContext';
import { Category } from '../../types';
import { toPersianDigits } from '../../utils/formatters';

export const AdminCategories: React.FC = () => {
  const { categories, categoriesStatus, saveCategory, deleteCategory, toggleCategoryActive, notify } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [saving, setSaving] = useState(false);

  const openModal = (cat: Category | null) => {
    setEditingCat(cat);
    setCatName(cat?.name ?? '');
    setCatSlug(cat?.slug ?? '');
    setCatOrder(String(cat?.order ?? 1));
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!catName.trim()) {
      notify('نام دسته‌بندی را وارد کنید.', 'error');
      return;
    }
    const slug = catSlug.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    if (!slug) {
      notify('شناسه URL (slug) نامعتبر است.', 'error');
      return;
    }
    const orderNum = Number(catOrder) || 1;

    const next: Category = {
      id: editingCat?.id ?? crypto.randomUUID(),
      name: catName.trim(),
      slug,
      order: orderNum,
      image: editingCat?.image ?? '',
      productCount: editingCat?.productCount ?? 0,
      active: editingCat?.active ?? true,
    };

    setSaving(true);
    try {
      await saveCategory(next);
      setModalOpen(false);
      notify(`دسته‌بندی «${next.name}» ذخیره شد.`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'خطا در ذخیره دسته‌بندی', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: Category) => {
    if (!window.confirm(`آیا از حذف دسته‌بندی «${cat.name}» مطمئن هستید؟`)) return;
    try {
      await deleteCategory(cat.id);
      notify(`دسته‌بندی «${cat.name}» حذف شد.`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'خطا در حذف دسته‌بندی', 'error');
    }
  };

  return (
    <AdminLayout
      title="دسته‌بندی‌ها"
      subtitle="مدیریت ساختار دسته‌ها، ترتیب نمایش و وضعیت فعال‌سازی"
      headerActions={
        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            add
          </span>
          <span>افزودن دسته</span>
        </button>
      }
    >
      {/* Status banners */}
      <section className="flex flex-col gap-gutter-sm">
        <AdminStatusBanner title="دسته‌بندی‌ها" status={categoriesStatus.loading ? 'loading' : categoriesStatus.error ? 'error' : 'loaded'} itemCount={categories.length} error={categoriesStatus.error} />
      </section>

      {/* Desktop Table */}
      <AdminDataState
        loading={categoriesStatus.loading}
        error={categoriesStatus.error}
        items={categories}
        emptyLabel="هیچ دسته‌بندی ثبت نشده است."
        onRetry={() => {}}
      >
        <section className="hidden md:block bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  ترتیب
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  تصویر
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  نام
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  Slug
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  تعداد محصولات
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
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-light-surface-container-low">
                  <td className="px-gutter-md py-gutter-md">
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {toPersianDigits(cat.order)}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {cat.image ? (
                      <SafeImage src={cat.image} alt={cat.name} className="w-14 h-10 rounded-sm object-cover border border-light-outline-variant" />
                    ) : (
                      <div className="w-14 h-10 rounded-sm object-cover border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface-variant text-body-xs">
                        تصویر
                      </div>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-label text-label-lg text-light-on-surface">
                    {cat.name}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant" dir="ltr">
                    {cat.slug || '—'}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums">
                    {toPersianDigits(cat.productCount)} محصول
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cat.active}
                        onChange={() => {
                          void toggleCategoryActive(cat.id);
                        }}
                        className="rounded-sm border-light-outline text-light-primary"
                      />
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-label text-label-md ${
                          cat.active
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        {cat.active ? 'فعال' : 'غیرفعال'}
                      </span>
                    </label>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openModal(cat)}
                        aria-label="ویرایش"
                        className="w-8 h-8 rounded-md hover:bg-light-surface-container flex items-center justify-center text-light-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cat)}
                        aria-label="حذف"
                        className="w-8 h-8 rounded-md hover:bg-light-error-container/50 flex items-center justify-center text-light-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </AdminDataState>

      {/* Mobile Card List */}
      <AdminDataState
        loading={categoriesStatus.loading}
        error={categoriesStatus.error}
        items={categories}
        emptyLabel="هیچ دسته‌بندی ثبت نشده است."
        onRetry={() => {}}
      >
        <section className="md:hidden flex flex-col gap-gutter-sm">
          {categories.map((cat) => (
            <article
              key={cat.id}
              onClick={() => openModal(cat)}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex items-center justify-between gap-gutter-sm cursor-pointer"
            >
              <div className="flex items-center gap-gutter-sm">
                {cat.image ? (
                  <SafeImage src={cat.image} alt={cat.name} className="w-12 h-10 rounded-sm object-cover border border-light-outline-variant" />
                ) : (
                  <div className="w-12 h-10 rounded-sm object-cover border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface-variant text-body-xs">
                    تصویر
                  </div>
                )}
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface">{cat.name}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {toPersianDigits(cat.productCount)} محصول • ترتیب {toPersianDigits(cat.order)}
                  </span>
                </div>
              </div>
              <span
                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                  cat.active
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                {cat.active ? 'فعال' : 'غیرفعال'}
              </span>
            </article>
          ))}
        </section>
      </AdminDataState>

      {/* Add/Edit Category Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-light-scrim/40 flex items-center justify-center p-gutter-md"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">افزودن / ویرایش دسته‌بندی</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="بستن"
                className="w-8 h-8 rounded-md hover:bg-light-surface-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <div className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">نام دسته</span>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Slug</span>
                <input
                  type="text"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  dir="ltr"
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
                />
                <p className="font-body text-body-xs text-light-on-surface-variant mt-gutter-xs">
                  فقط حروف انگلیسی، عدد، خط تیره و بدون فاصله
                </p>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">ترتیب نمایش</span>
                <input
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md tabular-nums"
                />
              </label>
            </div>
            <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-label text-label-lg cursor-pointer"
              >
                لغو
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleSave();
                }}
                disabled={saving}
                className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg cursor-pointer disabled:opacity-50"
              >
                {saving ? 'در حال ذخیره...' : 'ذخیره دسته'}
              </button>
            </footer>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
