import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { Customer, Product, Order } from '../../types';
import {
  productApi,
  orderApi,
  customerApi,
  extractApiError,
} from '../../services/api';
import { formatToman, toPersianDigits } from '../../utils/formatters';

interface PurchasedProduct extends Product {
  purchaseDate?: string;
  downloadUrl?: string;
}

export const SiteAccount: React.FC = () => {
  const { navigate, notify } = useStore();
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [purchasedProducts, setPurchasedProducts] = useState<PurchasedProduct[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAccount = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [custRes, prodRes, orderRes] = await Promise.all([
        customerApi.me(),
        productApi.getPurchased(),
        orderApi.getMine(),
      ]);
      setCustomer(custRes.data);
      setPurchasedProducts(prodRes.data);
      setOrders(orderRes.data);
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setError(message || 'خطا در بارگذاری اطلاعات حساب کاربری');
      notify(message || 'خطا در بارگذاری اطلاعات حساب کاربری', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      void fetchAccount();
    }
  }, [authLoading, isAuthenticated, fetchAccount]);

  const handleDownload = (product: PurchasedProduct) => {
    if (!product.downloadUrl) {
      notify('لینک دانلود برای این محصول موجود نیست.', 'error');
      return;
    }
    window.location.href = product.downloadUrl;
  };

  const formatStatus = (status: string): string => {
    const map: Record<string, string> = {
      pending: 'در انتظار پرداخت',
      pending_receipt: 'در انتظار تایید رسید',
      paid: 'پرداخت شده',
      reviewing: 'در حال بررسی',
      completed: 'تکمیل شده',
      suspended: 'م에게llo',
      cancelled: 'لغو شده',
      waiting_approval: 'در انتظار تایید',
      delivered: 'تحویل داده شده',
      queued: 'در صف',
      not_sent: 'ارسال نشده',
    };
    return map[status] || status;
  };

  const formatDate = (iso: string): string => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleDateString('fa-IR');
    } catch {
      return iso;
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-surface-container-lowest">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-info"></div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-surface-container-lowest px-gutter-lg">
        <div className="max-w-sm w-full bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl text-center">
          <h2 className="font-headline text-headline-lg font-bold text-dark-on-surface mb-gutter-sm">ورود gerekst است</h2>
          <p className="font-body text-body-md text-dark-on-surface-variant mb-gutter-lg">
            برای دسترسی به پنل کاربری، لطفاً وارد سیستم شوید.
          </p>
          <button
            onClick={() => navigate('site-login')}
            className="w-full px-gutter-lg py-gutter-md rounded-lg bg-info text-white font-label text-label-lg font-bold cursor-pointer hover:bg-info/90 transition-colors"
          >
            ورود به سیستم
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-surface-container-lowest">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-info"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-surface-container-lowest px-gutter-lg">
        <div className="max-w-sm w-full bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl text-center">
          <h2 className="font-headline text-headline-lg font-bold text-dark-on-surface mb-gutter-sm">خطا</h2>
          <p className="font-body text-body-md text-dark-on-surface-variant mb-gutter-lg">{error}</p>
          <button
            onClick={() => fetchAccount()}
            className="w-full px-gutter-lg py-gutter-md rounded-lg bg-dark-outline-variant text-dark-on-surface font-label text-label-lg font-bold cursor-pointer hover:bg-dark-outline-variant/70 transition-colors"
          >
            تلاش مجدد
          </button>
        </div>
      </div>
    );
  }

  const cust = customer;
  const hasPurchases = purchasedProducts.length > 0;
  const hasOrders = orders.length > 0;

  return (
    <div dir="rtl" className="min-h-screen flex flex-col bg-dark-surface-container-lowest text-dark-on-surface">
      <header className="border-b border-dark-outline-variant/40 bg-dark-surface-container-lowest/95 backdrop-blur-sm sticky top-0 z-20 px-gutter-lg py-4">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-gutter-md">
            <button
              type="button"
              onClick={() => navigate('site-home')}
              className="p-2 rounded-md hover:bg-dark-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-[20px] text-dark-on-surface-variant" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div>
              <h1 className="font-headline text-headline-lg font-bold text-dark-on-surface">پنل کاربری</h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant">مدیریت حساب، سفارشات و دانلودها</p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => fetchAccount()}
              className="px-gutter-md py-gutter-sm rounded-lg border border-dark-outline-variant bg-dark-surface-container-low text-dark-on-surface font-label text-label-md cursor-pointer hover:bg-dark-surface-container/50 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px] text-dark-on-surface-variant mr-1" aria-hidden="true">refresh</span>
              به‌روزرسانی
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="px-gutter-md py-gutter-sm rounded-lg border border-dark-outline-variant bg-dark-surface-container-low text-dark-on-surface font-label text-label-md cursor-pointer hover:bg-dark-surface-container/50 transition-colors"
            >
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-gutter-lg py-gutter-xl max-w-[1440px] mx-auto w-full">
        {/* Customer Profile Summary */}
        <section className="mb-gutter-xl">
          <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl mb-gutter-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-headline-md font-bold text-dark-on-surface">
                  {cust?.name || 'حساب کاربری'}
                </h2>
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  {cust?.email || ''}
                </p>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  وضعیت: <span className="font-bold">{cust?.status === 'active' ? 'فعال' : cust?.status}</span>
                </p>
              </div>
              <div className="flex flex-col gap-gutter-sm text-right">
                <div className="flex items-center justify-end gap-gutter-sm">
                  <span className="font-label text-label-lg font-bold text-info">{toPersianDigits(cust?.orderCount ?? 0)}</span>
                  <span className="font-body text-body-md text-dark-on-surface-variant">سفارش</span>
                </div>
                <div className="flex items-center justify-end gap-gutter-sm">
                  <span className="font-label text-label-lg font-bold text-dark-on-surface">
                    {formatToman(Number(cust?.totalSpent ?? 0))}
                  </span>
                  <span className="font-body text-body-md text-dark-on-surface-variant">مبلغ کل خریدها</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Purchased Products */}
        <section className="mb-gutter-xl">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg mb-gutter-lg">
            <h2 className="font-headline text-headline-md font-bold text-dark-on-surface">محصولات خریداری‌شده</h2>
            {!hasPurchases && (
              <p className="font-body text-body-md text-dark-on-surface-variant">
                شما هنوز محصولی خریداری نکرده‌اید.
              </p>
            )}
          </div>

          {!hasPurchases ? (
            <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl text-center">
              <span className="material-symbols-outlined text-[48px] text-dark-outline-variant mb-gutter-md block" aria-hidden="true">
                shopping_bag
              </span>
              <h3 className="font-headline text-headline-md font-bold text-dark-on-surface mb-gutter-sm">محصولی یافت نشد</h3>
              <p className="font-body text-body-md text-dark-on-surface-variant mb-gutter-lg">
                پس از پرداخت موفق، محصولات شما در اینجا نمایش داده می‌شوند.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {purchasedProducts.map((product) => {
                const media = product.media?.[0];
                const hasZip = product.hasTemplateZip;
                const isExpired = product.purchaseDate ? isDownloadExpired(product.purchaseDate) : false;
                return (
                  <div
                    key={product.id}
                    className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-md flex flex-col"
                  >
                    <div className="aspect-video bg-dark-surface-container-lowest rounded-lg overflow-hidden mb-gutter-md flex items-center justify-center">
                      {media?.url ? (
                        <img
                          src={media.url}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-dark-outline-variant">
                          <span className="material-symbols-outlined text-[32px]" aria-hidden="true">image</span>
                        </div>
                      )}
                    </div>
                    <h3 className="font-headline text-headline-sm font-bold text-dark-on-surface mb-gutter-xs line-clamp-2">
                      {product.name}
                    </h3>
                    <p className="font-body text-body-sm text-dark-on-surface-variant mb-gutter-sm">
                      {product.sku} • {formatToman(product.price)}
                    </p>
                    <p className="font-body text-body-xs text-dark-outline-variant mb-gutter-md">
                      تاریخ خرید: {formatDate(product.purchaseDate ?? '')}
                    </p>
                    {hasZip && product.downloadUrl ? (
                      <button
                        onClick={() => handleDownload(product)}
                        disabled={isExpired}
                        className={`w-full px-gutter-md py-gutter-md rounded-lg font-label text-label-lg font-bold transition-colors flex items-center justify-center gap-2 ${
                          isExpired
                            ? 'bg-dark-outline-variant text-dark-outline-variant/50 cursor-not-allowed border border-dark-outline-variant/30'
                            : 'bg-info text-white hover:bg-info/90 border border-info/30'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {isExpired ? 'error' : 'download'}
                        </span>
                        {isExpired ? 'منقضی شده' : 'دانلود قالب'}
                      </button>
                    ) : (
                      <button
                        className="w-full px-gutter-md py-gutter-md rounded-lg bg-dark-outline-variant text-dark-outline-variant font-label text-label-lg font-bold cursor-default"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">file_present</span>
                        فایل قابل دانلود نیست
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Order History */}
        <section>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg mb-gutter-lg">
            <h2 className="font-headline text-headline-md font-bold text-dark-on-surface">تاریخچه سفارشات</h2>
          </div>

          {!hasOrders ? (
            <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl text-center">
              <span className="material-symbols-outlined text-[48px] text-dark-outline-variant mb-gutter-md block" aria-hidden="true">
                receipt
              </span>
              <h3 className="font-headline text-headline-md font-bold text-dark-on-surface mb-gutter-sm">سفارشی یافت نشد</h3>
              <p className="font-body text-body-md text-dark-on-surface-variant">
                سفارشات شما در اینجا نمایش داده می‌شوند.
              </p>
            </div>
          ) : (
            <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-dark-outline-variant/10 border-b border-dark-outline-variant/30">
                    <th className="px-gutter-md py-gutter-md font-label text-label-sm font-bold text-dark-on-surface-variant w-1/3">مرجع سفارش</th>
                    <th className="px-gutter-md py-gutter-md font-label text-label-sm font-bold text-dark-on-surface-variant w-1/6">تاریخ</th>
                    <th className="px-gutter-md py-gutter-md font-label text-label-sm font-bold text-dark-on-surface-variant w-1/6">محصول</th>
                    <th className="px-gutter-md py-gutter-md font-label text-label-sm font-bold text-dark-on-surface-variant w-1/6">مبلغ</th>
                    <th className="px-gutter-md py-gutter-md font-label text-label-sm font-bold text-dark-on-surface-variant w-1/6">وضعیت پرداخت</th>
                    <th className="px-gutter-md py-gutter-md font-label text-label-sm font-bold text-dark-on-surface-variant w-1/6">وضعیت سفارش</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-outline-variant/20">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-dark-surface-container/30 transition-colors">
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-dark-on-surface">
                        {order.orderNumber || order.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-dark-on-surface-variant">
                        {formatDate(order.createdAt || order.date)}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-dark-on-surface">
                        {order.productName || 'محصول'}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-dark-on-surface">
                        {formatToman(order.amount || 0)}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                            order.paymentStatus === 'paid'
                              ? 'bg-dark-on-info/10 text-info border border-info/20'
                              : order.paymentStatus === 'pending_receipt'
                              ? 'bg-dark-outline-variant/10 text-dark-outline-variant border border-dark-outline-variant/30'
                              : 'bg-dark-outline-variant/10 text-dark-outline-variant border border-dark-outline-variant/30'
                          }`}
                        >
                          {formatStatus(order.paymentStatus)}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                            order.orderStatus === 'completed'
                              ? 'bg-dark-on-info/10 text-info border border-info/20'
                              : order.orderStatus === 'cancelled'
                              ? 'bg-dark-error/10 text-light-error border border-dark-error/20'
                              : order.orderStatus === 'reviewing'
                              ? 'bg-dark-outline-variant/10 text-dark-outline-variant border border-dark-outline-variant/30'
                              : 'bg-dark-outline-variant/10 text-dark-outline-variant border border-dark-outline-variant/30'
                          }`}
                        >
                          {formatStatus(order.orderStatus)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

function isDownloadExpired(purchaseDate: string): boolean {
  if (!purchaseDate) return false;
  const purchase = new Date(purchaseDate).getTime();
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  return now - purchase > thirtyDays;
}
