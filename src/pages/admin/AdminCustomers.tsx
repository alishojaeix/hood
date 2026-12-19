import React, { useEffect, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { useStore } from '../../context/StoreContext';
import { Customer } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const AdminCustomers: React.FC = () => {
  const { customers, updateCustomer, notify, navigate } = useStore();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(customers[0]?.id ?? '');
  const [noteDraft, setNoteDraft] = useState<string>(customers[0]?.adminNote ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [togglingBlock, setTogglingBlock] = useState(false);

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    );
  });

  const selectedCustomer: Customer | undefined =
    customers.find((c) => c.id === selectedId) ?? filtered[0] ?? customers[0];

  useEffect(() => {
    if (selectedCustomer) {
      setNoteDraft(selectedCustomer.adminNote);
    }
  }, [selectedCustomer?.id]);

  const selectCustomer = (c: Customer) => {
    setSelectedId(c.id);
    setNoteDraft(c.adminNote);
  };

  const renderStatusBadge = (status: Customer['status']) => {
    if (status === 'active') {
      return (
        <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          فعال
        </span>
      );
    }
    if (status === 'needs_approval') {
      return (
        <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
          نیاز به تایید
        </span>
      );
    }
    return (
      <span className="px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
        مسدودشده
      </span>
    );
  };

  const handleSaveProfile = async () => {
    if (!selectedCustomer || savingProfile) return;
    setSavingProfile(true);
    try {
      await updateCustomer(selectedCustomer.id, { adminNote: noteDraft });
      notify(`پروفایل ${selectedCustomer.name} ذخیره شد.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'خطا در ذخیره پروفایل مشتری', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!selectedCustomer || togglingBlock) return;
    const nextStatus: Customer['status'] =
      selectedCustomer.status === 'blocked' ? 'active' : 'blocked';
    setTogglingBlock(true);
    try {
      await updateCustomer(selectedCustomer.id, { status: nextStatus });
      notify(
        nextStatus === 'blocked'
          ? `حساب ${selectedCustomer.name} مسدود شد.`
          : `حساب ${selectedCustomer.name} مجدداً فعال شد.`,
        nextStatus === 'blocked' ? 'info' : 'success'
      );
    } catch (err: any) {
      notify(err?.message || 'خطا در تغییر وضعیت مشتری', 'error');
    } finally {
      setTogglingBlock(false);
    }
  };

  return (
    <AdminLayout
      title="مشتریان"
      subtitle={`${toPersianDigits(642 + customers.length - 3)} کاربر ثبت‌شده • مشاهده پروفایل و سوابق خرید`}
      headerActions={
        <label className="relative hidden sm:flex items-center w-72">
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
            placeholder="جستجوی نام، موبایل یا ایمیل..."
            className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest pr-10 pl-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
          />
        </label>
      }
    >
      {/* Mobile Search */}
      <label className="relative flex sm:hidden items-center w-full">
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
          placeholder="جستجوی نام، موبایل یا ایمیل..."
          className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest pr-10 pl-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
        />
      </label>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg items-start">
        {/* Customers Table */}
        <section className="xl:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    نام
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    شماره تماس
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    ایمیل
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تعداد سفارش
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    مجموع خرید
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    آخرین سفارش
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    وضعیت
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-gutter-md py-gutter-xl text-center text-light-on-surface-variant font-body text-body-md">
                      مشتری با این مشخصات یافت نشد.
                    </td>
                  </tr>
                ) : (
                  filtered.map((customer) => {
                    const isSelected = selectedCustomer?.id === customer.id;
                    return (
                      <tr
                        key={customer.id}
                        onClick={() => selectCustomer(customer)}
                        className={`cursor-pointer transition-colors duration-state-change ${
                          isSelected ? 'bg-light-surface-container-low' : 'hover:bg-light-surface-container-low'
                        }`}
                      >
                        <td className="px-gutter-md py-gutter-md font-label text-label-lg text-light-on-surface whitespace-nowrap">
                          {customer.name}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
                          {customer.phone}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap">
                          {customer.email}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums">
                          {toPersianDigits(customer.orderCount)}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                          {formatToman(customer.totalSpent, true)}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                          {customer.lastOrderDate}
                        </td>
                        <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                          {renderStatusBadge(customer.status)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Customer Detail Panel */}
        {selectedCustomer && (
          <aside
            aria-label="جزئیات مشتری"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-11 h-11 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-label text-label-lg shrink-0">
                  {selectedCustomer.initials}
                </div>
                <div>
                  <h2 className="font-title text-title-lg text-light-on-surface">{selectedCustomer.name}</h2>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {selectedCustomer.tier} • عضویت از {selectedCustomer.joinedDate}
                  </span>
                </div>
              </div>
              <span
                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-md shrink-0 ${
                  selectedCustomer.status === 'active'
                    ? 'bg-success-container text-on-success-container'
                    : selectedCustomer.status === 'needs_approval'
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-light-error-container text-light-on-error-container'
                }`}
              >
                {selectedCustomer.status === 'active'
                  ? 'حساب فعال'
                  : selectedCustomer.status === 'needs_approval'
                  ? 'نیاز به تایید'
                  : 'مسدودشده'}
              </span>
            </header>

            {/* اطلاعات شخصی */}
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface-variant">اطلاعات شخصی</h3>
              <p className="font-mono text-mono-sm text-light-on-surface tabular-nums">{selectedCustomer.phone}</p>
              <p className="font-mono text-mono-sm text-light-on-surface-variant">{selectedCustomer.email}</p>
            </div>

            {/* آدرس‌ها */}
            <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-sm">
              <h3 className="font-label text-label-md text-light-on-surface-variant">آدرس‌های ثبت‌شده</h3>
              {selectedCustomer.addresses.map((addr, i) => (
                <p key={i} className="font-body text-body-sm text-light-on-surface">
                  {addr}
                </p>
              ))}
            </div>

            {/* مجموع خرید و تاریخچه سفارش‌ها */}
            <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-label text-label-md text-light-on-surface-variant">تاریخچه سفارش‌ها</h3>
                <span className="font-label text-label-md text-light-on-surface tabular-nums">
                  مجموع: {formatToman(selectedCustomer.totalSpent, true)}
                </span>
              </div>
              <ul className="flex flex-col gap-gutter-xs">
                {selectedCustomer.recentOrderIds.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate('admin-orders')}
                      className="w-full flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low hover:bg-light-surface-container transition-colors cursor-pointer"
                    >
                      <span className="font-mono text-mono-sm text-light-on-surface">{item.id}</span>
                      <span className="font-body text-body-sm text-light-on-surface tabular-nums">
                        {formatToman(item.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* یادداشت مدیر و وضعیت حساب */}
            <label className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface">یادداشت مدیر</span>
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  void handleSaveProfile();
                }}
                disabled={savingProfile}
                className="flex-1 py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'در حال ذخیره...' : 'ذخیره پروفایل'}
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleToggleBlock();
                }}
                disabled={togglingBlock}
                className={`px-gutter-md py-gutter-sm rounded-md border font-label text-label-md cursor-pointer transition-colors disabled:opacity-50 ${
                  selectedCustomer.status === 'blocked'
                    ? 'border-success text-success hover:bg-success-container/30'
                    : 'border-light-error text-light-error hover:bg-light-error-container/30'
                }`}
              >
                {selectedCustomer.status === 'blocked' ? 'رفع مسدودی' : 'مسدودسازی'}
              </button>
            </div>
          </aside>
        )}
      </div>
    </AdminLayout>
  );
};
