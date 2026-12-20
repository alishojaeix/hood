import React from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { AdminDataState, AdminStatusBanner } from '../../components/AdminDataState';
import { useStore } from '../../context/StoreContext';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const AdminDashboard: React.FC = () => {
  const {
    navigate,
    setEditingProductId,
    orders,
    products,
    customers,
    categories,
    discounts,
    pendingOrdersCount,
    productsStatus,
    ordersStatus,
    discountsStatus,
    setSettingsSectionAnchor,
    isStaff,
  } = useStore();

  const lowStockProducts = products.filter((p) => p.stock <= 3);
  const topProducts = [...products]
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 3);
  const totalRevenue = orders.reduce(
    (sum, o) => sum + (o.paymentStatus === 'paid' ? o.amount : 0),
    0
  );

  const getOrderBadge = (orderStatus: string, paymentStatus: string) => {
    if (paymentStatus === 'paid' && orderStatus === 'completed') {
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md">
          پرداخت‌شده
        </span>
      );
    }
    if (paymentStatus === 'paid') {
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-info-container text-on-info-container font-label text-label-md">
          در حال آماده‌سازی
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
        در انتظار تایید تلگرام
      </span>
    );
  };

  // Admin only — guard by staff flag
  const canAdmin = isStaff;

  return (
    <AdminLayout
      title="داشبورد مدیریت"
      subtitle="نمای کلی فروش، سفارش‌ها و وضعیت فروشگاه"
      headerActions={
        <button
          type="button"
          onClick={() => {
            setEditingProductId(null);
            navigate('admin-product-editor');
          }}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            add
          </span>
          <span className="hidden sm:inline">افزودن محصول</span>
        </button>
      }
    >
      {/* Status banners per dataset */}
      <section className="flex flex-col gap-gutter-sm">
        <AdminStatusBanner title="محصولات" status={productsStatus.loading ? 'loading' : productsStatus.error ? 'error' : 'loaded'} itemCount={products.length} error={productsStatus.error} onRetry={productsStatus.error ? undefined : undefined} />
        <AdminStatusBanner title="سفارش‌ها" status={ordersStatus.loading ? 'loading' : ordersStatus.error ? 'error' : 'loaded'} itemCount={orders.length} error={ordersStatus.error} />
        <AdminStatusBanner title="تخفیف‌ها" status={discountsStatus.loading ? 'loading' : discountsStatus.error ? 'error' : 'loaded'} itemCount={discounts.length} error={discountsStatus.error} />
      </section>

      {/* KPI Cards — live data only */}
      <section aria-label="شاخص‌های کلیدی عملکرد" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">فروش کل (پرداخت‌شده)</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              payments
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(totalRevenue)} تومان
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">تعداد سفارش‌ها</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              receipt_long
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(orders.length)} سفارش
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">سفارش‌های در انتظار بررسی</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              notifications_active
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(pendingOrdersCount)} سفارش
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">مشتریان</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              group
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(customers.length)} کاربر
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">محصولات کم‌موجود</h2>
            <span className="material-symbols-outlined text-title-lg text-warning" aria-hidden="true">
              inventory
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(lowStockProducts.length)} محصول
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">دسته‌بندی‌ها</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              category
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(categories.length)} دسته
            </p>
          </div>
        </article>
      </section>

      {/* Bottom Grid: Recent Orders + Top Products + Low Stock Alert */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg items-start">
        <article className="xl:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">سفارش‌های اخیر</h2>
            <button
              type="button"
              onClick={() => navigate('admin-orders')}
              className="font-label text-label-md text-light-on-surface hover:underline cursor-pointer"
            >
              مشاهده همه
            </button>
          </header>
          <AdminDataState
            loading={ordersStatus.loading}
            error={ordersStatus.error}
            items={orders}
            onRetry={() => {}}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      شماره
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      مشتری
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      محصول
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      مبلغ
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      وضعیت
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {orders.slice(0, 4).map((ord) => (
                    <tr
                      key={ord.id}
                      onClick={() => navigate('admin-orders')}
                      className="hover:bg-light-surface-container-low cursor-pointer"
                    >
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {toPersianDigits(ord.id)}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {ord.customerName}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {ord.productName}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums">
                        {formatToman(ord.amount)}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {getOrderBadge(ord.orderStatus, ord.paymentStatus)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminDataState>
        </article>

        <div className="flex flex-col gap-gutter-lg">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">محصولات پرفروش</h2>
              <span className="font-label text-label-md text-light-on-surface-variant">بر اساس فروش</span>
            </header>
            <AdminDataState
              loading={productsStatus.loading}
              error={productsStatus.error}
              items={products}
              onRetry={() => {}}
            >
              <ul className="flex flex-col gap-gutter-md">
                {topProducts.map((prod) => (
                  <li key={prod.id} className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <SafeImage
                        src={prod.mainImage}
                        alt={prod.name}
                        fallbackLabel={prod.model}
                        className="w-12 h-9 rounded-sm object-cover border border-light-outline-variant shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-lg text-light-on-surface truncate">
                          {prod.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {toPersianDigits(prod.salesCount)} فروش
                        </span>
                      </div>
                    </div>
                    <span className="font-label text-label-md text-light-on-surface tabular-nums shrink-0" dir="ltr">
                      {formatToman(prod.discountPrice ?? prod.price)}
                    </span>
                  </li>
                ))}
              </ul>
            </AdminDataState>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">هشدار موجودی لایسنس</h2>
              <span className="material-symbols-outlined text-title-lg text-warning" aria-hidden="true">
                warning
              </span>
            </header>
            <AdminDataState
              loading={productsStatus.loading}
              error={productsStatus.error}
              items={lowStockProducts}
              emptyLabel="همه محصولات موجودی کافی دارند."
              onRetry={() => {}}
            >
              <ul className="flex flex-col gap-gutter-sm">
                {lowStockProducts.map((item) => (
                  <li
                    key={item.id}
                    onClick={() => {
                      setEditingProductId(item.id);
                      navigate('admin-product-editor');
                    }}
                    className="flex items-center justify-between p-gutter-sm rounded-md bg-warning-container/50 cursor-pointer hover:bg-warning-container transition-colors"
                  >
                    <span className="font-body text-body-sm text-on-warning-container">{item.name}</span>
                    <span className="font-label text-label-md text-on-warning-container tabular-nums">
                      {toPersianDigits(item.stock)} عدد باقی‌مانده
                    </span>
                  </li>
                ))}
              </ul>
            </AdminDataState>
          </article>
        </div>
      </section>
    </AdminLayout>
  );
};
