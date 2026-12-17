import React, { useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { formatMillions, formatToman, toPersianDigits } from '../../utils/formatters';

type ChartRange = '7d' | '30d' | 'year';

const CHART_DATA: Record<
  ChartRange,
  { subtitle: string; bars: { label: string; value: string; heightPct: number; highlight?: boolean; primary?: boolean }[] }
> = {
  '7d': {
    subtitle: 'روند درآمد روزانه بر حسب میلیون تومان',
    bars: [
      { label: 'شنبه', value: '۱۸.۲', heightPct: 45 },
      { label: 'یکشنبه', value: '۲۴.۵', heightPct: 62 },
      { label: 'دوشنبه', value: '۱۵.۰', heightPct: 38 },
      { label: 'سه‌شنبه', value: '۳۲.۸', heightPct: 85, primary: true },
      { label: 'چهارشنبه', value: '۲۸.۰', heightPct: 72 },
      { label: 'پنج‌شنبه', value: '۲۱.۴', heightPct: 54 },
      { label: 'امروز', value: '۱۴.۸', heightPct: 42, highlight: true },
    ],
  },
  '30d': {
    subtitle: 'روند درآمد هفتگی در ۳۰ روز گذشته (میلیون تومان)',
    bars: [
      { label: 'هفته ۱', value: '۴۸.۵', heightPct: 56 },
      { label: 'هفته ۲', value: '۶۱.۲', heightPct: 74 },
      { label: 'هفته ۳', value: '۵۳.۹', heightPct: 64 },
      { label: 'هفته ۴', value: '۸۴.۷', heightPct: 92, primary: true },
    ],
  },
  year: {
    subtitle: 'عملکرد فروش فصلی سال ۱۴۰۵ (میلیون تومان)',
    bars: [
      { label: 'بهار', value: '۴۱۰', heightPct: 52 },
      { label: 'تابستان', value: '۵۸۰', heightPct: 74 },
      { label: 'پاییز', value: '۷۲۰', heightPct: 90, primary: true },
      { label: 'زمستان', value: '۲۴۸', heightPct: 38, highlight: true },
    ],
  },
};

export const AdminDashboard: React.FC = () => {
  const {
    navigate,
    setEditingProductId,
    orders,
    products,
    customers,
    pendingOrdersCount,
    setSettingsSectionAnchor,
  } = useStore();
  const [chartRange, setChartRange] = useState<ChartRange>('7d');

  const lowStockProducts = products.filter((p) => p.stock <= 3);
  const topProducts = [...products].sort((a, b) => b.salesCount - a.salesCount).slice(0, 3);
  const activeChart = CHART_DATA[chartRange];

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

  return (
    <AdminLayout
      title="داشبورد مدیریت"
      subtitle="نمای کلی فروش، سفارش‌ها و وضعیت فروشگاه ALIMODES"
      headerActions={
        <>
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
          <div className="flex items-center gap-gutter-sm pr-gutter-sm border-r border-light-outline-variant">
            <div className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center font-label text-label-md text-light-on-surface">
              ع‌ش
            </div>
            <div className="hidden md:flex flex-col">
              <span className="font-label text-label-md text-light-on-surface">علی شجاعی</span>
              <span className="font-body text-label-sm text-light-on-surface-variant">@Alishojaeix</span>
            </div>
          </div>
        </>
      }
    >
      {/* 6 KPI Cards */}
      <section aria-label="شاخص‌های کلیدی عملکرد" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">فروش امروز</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              payments
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              ۱۴,۸۵۰,۰۰۰ تومان
            </p>
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums">
              +۱۸٪
            </span>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">فروش ماه</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              trending_up
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              ۲۴۸,۳۰۰,۰۰۰ تومان
            </p>
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums">
              +۲۴٪
            </span>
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
              {toPersianDigits(180 + orders.length)} سفارش
            </p>
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-md">
              این ماه
            </span>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">سفارش‌های جدید</h2>
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
              notifications_active
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {toPersianDigits(pendingOrdersCount)} سفارش
            </p>
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-info-container text-on-info-container font-label text-label-md">
              نیاز به بررسی
            </span>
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
              {toPersianDigits(639 + customers.length)} کاربر
            </p>
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums">
              +۳۸ جدید
            </span>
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
              {toPersianDigits(lowStockProducts.length + 1)} محصول
            </p>
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
              هشدار ظرفیت
            </span>
          </div>
        </article>
      </section>

      {/* Sales Chart + Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
        <article className="lg:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                {chartRange === '7d'
                  ? 'نمودار فروش ۷ روز گذشته'
                  : chartRange === '30d'
                  ? 'نمودار فروش ۳۰ روز گذشته'
                  : 'نمودار فروش امسال'}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">{activeChart.subtitle}</p>
            </div>
            <div className="flex items-center gap-gutter-xs bg-light-surface-container-low p-1 rounded-md">
              {(
                [
                  { id: '7d', label: '۷ روز' },
                  { id: '30d', label: '۳۰ روز' },
                  { id: 'year', label: 'امسال' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartRange(tab.id)}
                  className={`px-gutter-sm py-1 rounded-sm font-label text-label-md cursor-pointer transition-colors ${
                    chartRange === tab.id
                      ? 'bg-light-surface-container-lowest text-light-on-surface'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </header>

          <div className="flex items-end justify-between gap-gutter-sm h-52 pt-gutter-lg border-b border-light-outline-variant pb-gutter-sm">
            {activeChart.bars.map((bar) => (
              <div key={bar.label} className="flex-1 flex flex-col items-center gap-gutter-xs h-full justify-end">
                <span
                  className={`font-label text-label-sm tabular-nums ${
                    bar.highlight ? 'text-light-on-surface' : 'text-light-on-surface-variant'
                  }`}
                >
                  {bar.value}
                </span>
                <div
                  style={{ height: `${bar.heightPct}%` }}
                  className={`w-full max-w-[36px] rounded-t-sm transition-all duration-300 ${
                    bar.primary
                      ? 'bg-light-primary'
                      : bar.highlight
                      ? 'bg-light-primary-container'
                      : 'bg-light-surface-container-highest'
                  }`}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-light-on-surface-variant font-label text-label-md">
            {activeChart.bars.map((bar) => (
              <span
                key={bar.label}
                className={`flex-1 text-center ${bar.highlight ? 'text-light-on-surface' : ''}`}
              >
                {bar.label}
              </span>
            ))}
          </div>
        </article>

        {/* Quick Actions */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <header>
            <h2 className="font-title text-title-lg text-light-on-surface">دسترسی سریع (Quick Actions)</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">عملیات پرکاربرد روزانه مدیر</p>
          </header>
          <div className="flex flex-col gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                setEditingProductId(null);
                navigate('admin-product-editor');
              }}
              className="w-full text-right border border-light-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer"
            >
              <span className="w-9 h-9 rounded-md bg-light-surface-container flex items-center justify-center text-light-on-surface shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  add_box
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface">افزودن قالب جدید</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">انتشار محصول در کاتالوگ work</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('admin-cms')}
              className="w-full text-right border border-light-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer"
            >
              <span className="w-9 h-9 rounded-md bg-light-surface-container flex items-center justify-center text-light-on-surface shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  edit_note
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface">ویرایش Hero و کمپین‌ها</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">تغییر متن و تصویر صفحه اصلی</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('admin-discounts')}
              className="w-full text-right border border-light-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer"
            >
              <span className="w-9 h-9 rounded-md bg-light-surface-container flex items-center justify-center text-light-on-surface shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  local_offer
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface">ساخت کد تخفیف</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">ایجاد کمپین تخفیف درصدی یا ثابت</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsSectionAnchor('telegram');
                navigate('admin-settings');
              }}
              className="w-full text-right border border-light-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer"
            >
              <span className="w-9 h-9 rounded-md bg-light-surface-container flex items-center justify-center text-light-on-surface shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  send
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface">تنظیمات خرید تلگرام</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">مدیریت لینک @Alishojaeix</span>
              </div>
            </button>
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
        </article>

        <div className="flex flex-col gap-gutter-lg">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">محصولات پرفروش</h2>
              <span className="font-label text-label-md text-light-on-surface-variant">این ماه</span>
            </header>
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
                    {formatMillions(prod.discountPrice ?? prod.price)}
                  </span>
                </li>
              ))}
            </ul>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">هشدار موجودی لایسنس</h2>
              <span className="material-symbols-outlined text-title-lg text-warning" aria-hidden="true">
                warning
              </span>
            </header>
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
          </article>
        </div>
      </section>
    </AdminLayout>
  );
};
