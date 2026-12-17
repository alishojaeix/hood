import React, { useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { useStore } from '../../context/StoreContext';
import { DiscountCode } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const AdminDiscounts: React.FC = () => {
  const { discounts, saveDiscount, products, categories, notify } = useStore();
  const formRef = useRef<HTMLElement>(null);

  const initialCode = discounts[0] ?? {
    id: `disc-${Date.now()}`,
    code: 'ALIMODES20',
    type: 'percentage' as const,
    value: 20,
    minPurchase: 2000000,
    maxDiscount: 1500000,
    startDate: '۱۴۰۵/۰۹/۰۱',
    endDate: '۱۴۰۵/۱۰/۳۰',
    usedCount: 0,
    usageLimit: 100,
    applicableProduct: 'همه محصولات',
    applicableCategory: 'work',
    status: 'active' as const,
  };

  const [form, setForm] = useState<DiscountCode>(initialCode);

  const handleNewDiscount = () => {
    setForm({
      id: `disc-${Date.now()}`,
      code: '',
      type: 'percentage',
      value: 15,
      minPurchase: 1000000,
      maxDiscount: 1000000,
      startDate: '۱۴۰۵/۰۹/۲۶',
      endDate: '۱۴۰۵/۱۰/۳۰',
      usedCount: 0,
      usageLimit: 50,
      applicableProduct: 'همه محصولات',
      applicableCategory: 'همه دسته‌بندی‌ها',
      status: 'active',
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectRow = (d: DiscountCode) => {
    setForm(d);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = form.code.trim().toUpperCase();
    if (!cleanedCode) {
      notify('لطفاً کد تخفیف را وارد کنید.', 'error');
      return;
    }
    saveDiscount({
      ...form,
      code: cleanedCode,
    });
    notify(`کد تخفیف ${cleanedCode} با موفقیت ذخیره شد.`, 'success');
  };

  const renderStatusBadge = (status: DiscountCode['status']) => {
    if (status === 'active') {
      return (
        <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          فعال
        </span>
      );
    }
    if (status === 'expired') {
      return (
        <span className="px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
          منقضی
        </span>
      );
    }
    return (
      <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
        غیرفعال
      </span>
    );
  };

  return (
    <AdminLayout
      title="کدهای تخفیف"
      subtitle="تعریف کدهای درصدی و مبلغ ثابت با سقف تخفیف و محدودیت مصرف"
      headerActions={
        <button
          type="button"
          onClick={handleNewDiscount}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            add
          </span>
          <span>ایجاد کد تخفیف</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg items-start">
        {/* Discount Codes Table */}
        <section className="xl:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    کد
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    نوع
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    مقدار
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    شروع
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    پایان
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    استفاده / سقف
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    وضعیت
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {discounts.map((d) => {
                  const isEditing = form.id === d.id;
                  return (
                    <tr
                      key={d.id}
                      onClick={() => handleSelectRow(d)}
                      className={`cursor-pointer transition-colors ${
                        isEditing ? 'bg-light-surface-container-low' : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface whitespace-nowrap">
                        {d.code}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                        {d.type === 'percentage' ? 'درصدی' : 'مبلغ ثابت'}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-label text-label-lg text-light-on-surface tabular-nums whitespace-nowrap">
                        {d.type === 'percentage'
                          ? `${toPersianDigits(d.value)}٪`
                          : formatToman(d.value, true)}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        {d.startDate}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        {d.endDate}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                        {toPersianDigits(d.usedCount)} / {toPersianDigits(d.usageLimit)}
                      </td>
                      <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                        {renderStatusBadge(d.status)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Create / Edit Discount Form */}
        <section
          ref={formRef}
          id="discount-form"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h2 className="font-title text-title-lg text-light-on-surface">ایجاد / ویرایش کد تخفیف</h2>
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">کد تخفیف (Code)</span>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="ALIMODES20"
                dir="ltr"
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">نوع (Percentage / Fixed)</span>
                <select
                  value={form.type}
                  onChange={(e) =>
                    setForm({ ...form, type: e.target.value as 'percentage' | 'fixed' })
                  }
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
                >
                  <option value="percentage">درصدی (%)</option>
                  <option value="fixed">مبلغ ثابت (تومان)</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">مقدار (Value)</span>
                <input
                  type="number"
                  min={0}
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: Number(e.target.value) || 0 })}
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">حداقل خرید (تومان)</span>
                <input
                  type="number"
                  min={0}
                  value={form.minPurchase}
                  onChange={(e) => setForm({ ...form, minPurchase: Number(e.target.value) || 0 })}
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">حداکثر تخفیف (تومان)</span>
                <input
                  type="number"
                  min={0}
                  value={form.maxDiscount}
                  onChange={(e) => setForm({ ...form, maxDiscount: Number(e.target.value) || 0 })}
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">تاریخ شروع</span>
                <input
                  type="text"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">تاریخ پایان</span>
                <input
                  type="text"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">محدودیت استفاده (Usage Limit)</span>
              <input
                type="number"
                min={1}
                value={form.usageLimit}
                onChange={(e) => setForm({ ...form, usageLimit: Number(e.target.value) || 1 })}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">محصولات مجاز (Products)</span>
              <select
                value={form.applicableProduct}
                onChange={(e) => setForm({ ...form, applicableProduct: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              >
                <option value="همه محصولات">همه محصولات</option>
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">دسته‌بندی‌ها (Categories)</span>
              <select
                value={form.applicableCategory}
                onChange={(e) => setForm({ ...form, applicableCategory: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              >
                <option value="همه دسته‌بندی‌ها">همه دسته‌بندی‌ها</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">وضعیت (Status)</span>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as DiscountCode['status'] })
                }
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              >
                <option value="active">فعال</option>
                <option value="inactive">غیرفعال</option>
                <option value="expired">منقضی</option>
              </select>
            </label>

            <button
              type="submit"
              className="mt-gutter-sm w-full py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              ذخیره کد تخفیف
            </button>
          </form>
        </section>
      </div>
    </AdminLayout>
  );
};
