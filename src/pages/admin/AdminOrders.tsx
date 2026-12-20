import React, { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { Order } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const AdminOrders: React.FC = () => {
  const { orders, updateOrder, notify } = useStore();

  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [shippingFilter, setShippingFilter] = useState('all');
  const [receiptModalOrder, setReceiptModalOrder] = useState<Order | null>(null);
  const [actionBusyOrderId, setActionBusyOrderId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const matchQ =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.trackingNumber ?? '').toLowerCase().includes(q);
      const matchOrder = orderStatusFilter === 'all' || o.orderStatus === orderStatusFilter;
      const matchPay = paymentFilter === 'all' || o.paymentStatus === paymentFilter;
      const matchShip = shippingFilter === 'all' || o.shippingStatus === shippingFilter;
      // Note: order dates are stored as Persian strings from the API; real
      // relative-date filtering (today/7d/month) requires a Persian-calendar
      // library. Until then, dateFilter is informational and does not exclude
      // any orders so results are never wrongly hidden.
      const matchDate = true;
      return matchQ && matchOrder && matchPay && matchShip && matchDate;
    });
  }, [orders, search, dateFilter, orderStatusFilter, paymentFilter, shippingFilter]);

  const selectedOrder =
    orders.find((o) => o.id === selectedOrderId) ?? filteredOrders[0] ?? orders[0];

  const [noteDraft, setNoteDraft] = useState<string>(selectedOrder?.adminNote ?? '');

  useEffect(() => {
    if (orders.length === 0) {
      if (selectedOrderId) setSelectedOrderId('');
      return;
    }
    if (!orders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(orders[0].id);
    }
  }, [orders, selectedOrderId]);

  useEffect(() => {
    if (selectedOrder) {
      setNoteDraft(selectedOrder.adminNote);
    }
  }, [selectedOrder?.id]);

  const selectOrder = (ord: Order) => {
    setSelectedOrderId(ord.id);
    setNoteDraft(ord.adminNote);
  };

  const handleApprove = async (ord: Order): Promise<boolean> => {
    if (actionBusyOrderId) return false;
    setActionBusyOrderId(ord.id);
    try {
      const note = selectedOrder?.id === ord.id ? noteDraft : ord.adminNote;
      await updateOrder(ord.id, {
        paymentStatus: 'paid',
        orderStatus: 'completed',
        shippingStatus: 'delivered',
        adminNote: note || 'واریز تایید و فایل تحویل داده شد.',
      });
      notify(`واریز سفارش ${ord.id} تایید شد و وضعیت به تکمیل تغییر یافت.`, 'success');
      return true;
    } catch (err: any) {
      notify(err?.message || 'خطا در تایید سفارش', 'error');
      return false;
    } finally {
      setActionBusyOrderId(null);
    }
  };

  const handleReject = async (ord: Order): Promise<boolean> => {
    if (actionBusyOrderId) return false;
    setActionBusyOrderId(ord.id);
    try {
      const note = selectedOrder?.id === ord.id ? noteDraft : ord.adminNote;
      await updateOrder(ord.id, {
        paymentStatus: 'pending',
        orderStatus: 'cancelled',
        shippingStatus: 'not_sent',
        adminNote: note || 'رسید پرداخت مورد تایید قرار نگرفت.',
      });
      notify(`رسید سفارش ${ord.id} رد شد.`, 'info');
      return true;
    } catch (err: any) {
      notify(err?.message || 'خطا در رد رسید سفارش', 'error');
      return false;
    } finally {
      setActionBusyOrderId(null);
    }
  };

  const handleReceiptModalApprove = async (ord: Order) => {
    const ok = await handleApprove(ord);
    if (ok) setReceiptModalOrder(null);
  };

  const handleReceiptModalReject = async (ord: Order) => {
    const ok = await handleReject(ord);
    if (ok) setReceiptModalOrder(null);
  };

  const paymentLabel: Record<Order['paymentStatus'], { text: string; cls: string }> = {
    pending_receipt: { text: 'در انتظار تایید رسید', cls: 'bg-info-container text-on-info-container' },
    paid: { text: 'پرداخت‌شده', cls: 'bg-success-container text-on-success-container' },
    pending: { text: 'در انتظار', cls: 'bg-warning-container text-on-warning-container' },
  };

  const orderLabel: Record<Order['orderStatus'], { text: string; cls: string }> = {
    reviewing: { text: 'در حال بررسی', cls: 'bg-warning-container text-on-warning-container' },
    completed: { text: 'تکمیل', cls: 'bg-success-container text-on-success-container' },
    suspended: { text: 'معلق', cls: 'bg-warning-container text-on-warning-container' },
    cancelled: { text: 'رد شده', cls: 'bg-light-error-container text-light-on-error-container' },
  };

  const shippingLabel: Record<Order['shippingStatus'], { text: string; cls: string }> = {
    waiting_approval: { text: 'منتظر تایید', cls: 'bg-light-surface-container text-light-on-surface-variant' },
    delivered: { text: 'تحویل فایل', cls: 'bg-info-container text-on-info-container' },
    queued: { text: 'در صف', cls: 'bg-light-surface-container text-light-on-surface-variant' },
    not_sent: { text: 'ارسال نشده', cls: 'bg-light-surface-container text-light-on-surface-variant' },
  };

  return (
    <AdminLayout
      title="سفارش‌ها"
      subtitle="پیگیری پرداخت، وضعیت سفارش و جزئیات تحویل فایل قالب"
    >
      {/* Filters */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-sm">
        <label className="relative flex items-center">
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
            placeholder="شماره سفارش یا نام مشتری..."
            className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest pr-10 pl-gutter-md py-gutter-sm font-body text-body-md"
          />
        </label>
        <select
          aria-label="فیلتر تاریخ"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
        >
          <option value="all">بازه زمانی: همه</option>
          <option value="today">امروز</option>
          <option value="7d">۷ روز گذشته</option>
          <option value="month">این ماه</option>
        </select>
        <select
          aria-label="وضعیت سفارش"
          value={orderStatusFilter}
          onChange={(e) => setOrderStatusFilter(e.target.value)}
          className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
        >
          <option value="all">وضعیت سفارش: همه</option>
          <option value="completed">تکمیل شده</option>
          <option value="reviewing">در حال بررسی</option>
          <option value="suspended">معلق</option>
          <option value="cancelled">رد / لغو شده</option>
        </select>
        <select
          aria-label="وضعیت پرداخت"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
        >
          <option value="all">وضعیت پرداخت: همه</option>
          <option value="paid">پرداخت‌شده</option>
          <option value="pending_receipt">در انتظار تایید رسید</option>
          <option value="pending">در انتظار</option>
        </select>
        <select
          aria-label="وضعیت ارسال"
          value={shippingFilter}
          onChange={(e) => setShippingFilter(e.target.value)}
          className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
        >
          <option value="all">وضعیت ارسال: همه</option>
          <option value="delivered">تحویل آنلاین انجام شد</option>
          <option value="queued">در صف ارسال</option>
          <option value="not_sent">ارسال نشده</option>
          <option value="waiting_approval">منتظر تایید</option>
        </select>
      </section>

      {/* Orders Table + Order Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg items-start">
        <section className="xl:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    شماره سفارش
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    مشتری
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تاریخ
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    مبلغ
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    پرداخت
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    سفارش
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    ارسال
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    عملیات
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredOrders.map((ord) => {
                  const isSel = selectedOrder?.id === ord.id;
                  const pay = paymentLabel[ord.paymentStatus];
                  const st = orderLabel[ord.orderStatus];
                  const sh = shippingLabel[ord.shippingStatus];
                  return (
                    <tr
                      key={ord.id}
                      onClick={() => selectOrder(ord)}
                      className={`cursor-pointer ${
                        isSel ? 'bg-light-surface-container-low' : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {toPersianDigits(ord.id)}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {ord.customerName}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {ord.date}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface tabular-nums">
                        {formatToman(ord.amount, true)}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${pay.cls}`}>
                          {pay.text}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${st.cls}`}>
                          {st.text}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${sh.cls}`}>
                          {sh.text}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectOrder(ord);
                          }}
                          className="font-label text-label-md text-light-on-surface underline whitespace-nowrap cursor-pointer"
                        >
                          {ord.paymentStatus === 'pending_receipt' ? 'بررسی فیش' : 'جزئیات'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Order Detail Panel */}
        {selectedOrder && (
          <aside
            aria-label="جزئیات سفارش انتخاب‌شده"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface font-mono">
                  {toPersianDigits(selectedOrder.id)}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  ثبت در {selectedOrder.date} — {selectedOrder.time}
                </p>
              </div>
              <span
                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-md ${
                  paymentLabel[selectedOrder.paymentStatus].cls
                }`}
              >
                {paymentLabel[selectedOrder.paymentStatus].text}
              </span>
            </header>

            {selectedOrder.trackingNumber && (
              <div className="flex flex-col gap-gutter-xs p-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant">
                <div className="flex items-center justify-between">
                  <h3 className="font-label text-label-md text-light-on-surface">
                    فیش کارت به کارت و شماره پیگیری
                  </h3>
                  <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                    {selectedOrder.trackingNumber}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  کارت مقصد: {selectedOrder.destinationCard ?? '—'}
                </p>
                <div className="flex items-center justify-between gap-gutter-sm pt-1">
                  <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      receipt
                    </span>
                    <span>اسکرین‌شات فیش مشتری</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReceiptModalOrder(selectedOrder)}
                    className="px-gutter-sm py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm cursor-pointer"
                  >
                    مشاهده فیش
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface-variant">محصولات سفارش</h3>
              <div className="flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low">
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-light-on-surface">
                    {selectedOrder.productName}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    تعداد: {toPersianDigits(selectedOrder.quantity)} لایسنس
                  </span>
                </div>
                <span className="font-label text-label-md text-light-on-surface tabular-nums">
                  {formatToman(selectedOrder.amount)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-sm">
              <h3 className="font-label text-label-md text-light-on-surface-variant">اطلاعات مشتری و آدرس</h3>
              <p className="font-body text-body-sm text-light-on-surface">
                {selectedOrder.customerName} — {selectedOrder.customerPhone}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
                {selectedOrder.customerAddress}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm border-t border-light-outline-variant pt-gutter-sm">
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">روش ارسال</span>
                <span className="font-body text-body-sm text-light-on-surface">{selectedOrder.shippingMethod}</span>
              </div>
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">روش پرداخت</span>
                <span className="font-body text-body-sm text-light-on-surface">{selectedOrder.paymentMethod}</span>
              </div>
            </div>

            <label className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface">یادداشت مدیر / دلیل رد</span>
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                placeholder="پس از تطبیق با حساب بانکی تایید یا دلیل رد را ثبت کنید..."
              />
            </label>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  void handleApprove(selectedOrder);
                }}
                disabled={actionBusyOrderId === selectedOrder.id}
                className="py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                تایید واریز
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleReject(selectedOrder);
                }}
                disabled={actionBusyOrderId === selectedOrder.id}
                className="py-gutter-sm rounded-md border border-light-error text-light-error font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                رد رسید
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Receipt Preview Modal */}
      {receiptModalOrder && (
        <div
          className="fixed inset-0 z-50 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          onClick={() => setReceiptModalOrder(null)}
        >
          <div
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between">
              <h3 className="font-title text-title-lg text-light-on-surface">
                فیش واریزی سفارش {toPersianDigits(receiptModalOrder.id)}
              </h3>
              <button
                type="button"
                onClick={() => setReceiptModalOrder(null)}
                aria-label="بستن"
                className="w-8 h-8 rounded-md hover:bg-light-surface-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <SafeImage
              src={receiptModalOrder.receiptPreviewUrl || ''}
              alt="تصویر رسید واریز"
              className="w-full aspect-[16/10] object-cover rounded-md border border-light-outline-variant"
            />
            <div className="flex flex-col gap-1 p-gutter-sm rounded-md bg-light-surface-container-low font-body text-body-sm">
              <span>شماره پیگیری: {receiptModalOrder.trackingNumber}</span>
              <span>فایل: {receiptModalOrder.receiptFileName || 'receipt.jpg'}</span>
              <span>مبلغ: {formatToman(receiptModalOrder.amount)}</span>
            </div>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  void handleReceiptModalApprove(receiptModalOrder);
                }}
                disabled={actionBusyOrderId === receiptModalOrder.id}
                className="py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                تایید واریز
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleReceiptModalReject(receiptModalOrder);
                }}
                disabled={actionBusyOrderId === receiptModalOrder.id}
                className="py-gutter-sm rounded-md border border-light-error text-light-error font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                رد رسید
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
