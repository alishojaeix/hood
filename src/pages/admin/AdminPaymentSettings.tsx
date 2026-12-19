import React, { useEffect, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { PaymentSettings } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

export const AdminPaymentSettings: React.FC = () => {
  const { paymentSettings, updatePaymentSettings, products, createOrder, notify, navigate } =
    useStore();

  const [viewMode, setViewMode] = useState<'admin' | 'customer'>('admin');
  const [draft, setDraft] = useState<PaymentSettings>(paymentSettings);
  const lastSyncedRef = useRef<PaymentSettings>(paymentSettings);
  const [savingPayment, setSavingPayment] = useState(false);
  const [submittingReceipt, setSubmittingReceipt] = useState(false);

  // Hydrate from asynchronously loaded payment settings unless the admin has
  // unsaved edits in the form.
  useEffect(() => {
    const hasUnsavedEdits =
      JSON.stringify(draft) !== JSON.stringify(lastSyncedRef.current);
    if (!hasUnsavedEdits && JSON.stringify(paymentSettings) !== JSON.stringify(draft)) {
      setDraft(paymentSettings);
    }
    lastSyncedRef.current = paymentSettings;
  }, [paymentSettings]);

  const updateDraft = (patch: Partial<PaymentSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  // Customer preview upload state
  const previewProduct = products[0];
  const previewAmount = previewProduct ? previewProduct.discountPrice ?? previewProduct.price : 4900000;
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<'amount' | 'card' | null>(null);

  const adminRef = useRef<HTMLElement>(null);
  const customerRef = useRef<HTMLElement>(null);

  const switchMode = (mode: 'admin' | 'customer') => {
    setViewMode(mode);
    const target = mode === 'admin' ? adminRef.current : customerRef.current;
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSavePayment = async () => {
    if (savingPayment) return;
    setSavingPayment(true);
    try {
      await updatePaymentSettings(draft);
      lastSyncedRef.current = draft;
      notify('تنظیمات کارت به کارت ذخیره شد.', 'success');
    } catch (err: any) {
      notify(err?.message || 'خطا در ذخیره تنظیمات پرداخت', 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleCopy = (value: string, type: 'amount' | 'card') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedFlag(type);
    notify('در حافظه کپی شد.', 'info');
    setTimeout(() => setCopiedFlag(null), 1400);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptFileName('');
      setReceiptPreviewUrl('');
      return;
    }
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitCustomerReceipt = async () => {
    if (submittingReceipt) return;
    if (!trackingNumber.trim()) {
      notify('لطفاً شماره پیگیری تراکنش را وارد کنید.', 'error');
      return;
    }
    setSubmittingReceipt(true);
    try {
      const created = await createOrder({
        customerName: 'مشتری پیش‌نمایش',
        customerPhone: '۰۹۱۲۰۰۰۰۰۰۰',
        customerAddress: 'تحویل دیجیتال پس از تایید واریز بانکی',
        productName: previewProduct?.name ?? 'قالب فروشگاهی مینیمال آلیمُدز',
        quantity: 1,
        amount: previewAmount,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۰۰',
        paymentStatus: 'pending_receipt',
        orderStatus: 'reviewing',
        shippingStatus: 'waiting_approval',
        trackingNumber: trackingNumber.trim(),
        destinationCard: draft.cardNumber,
        receiptFileName: receiptFileName || 'receipt-preview.jpg',
        receiptPreviewUrl: receiptPreviewUrl || previewProduct?.mainImage,
        paymentMethod: 'کارت به کارت',
        shippingMethod: 'تحویل آنی فایل',
        adminNote: 'ثبت‌شده از پیش‌نمایش صفحه پرداخت مشتری',
      });
      if (!created) return;
      setSubmittedOrderId(created.id);
      notify(`سفارش ${created.id} ثبت شد و به لیست سفارش‌ها اضافه گردید.`, 'success');
    } catch {
      // createOrder reports failures via notify.
    } finally {
      setSubmittingReceipt(false);
    }
  };

  const formattedCardPreview = draft.cardNumber.replace(/\s+/g, ' ').trim();

  return (
    <AdminLayout
      title="تنظیمات پرداخت و کارت به کارت"
      subtitle="مدیریت شماره کارت مقصد مدیر و پیش‌نمایش صفحه ثبت فیش مشتری"
      headerActions={
        <div className="flex items-center gap-gutter-xs bg-light-surface-container-low p-1 rounded-md">
          <button
            type="button"
            onClick={() => switchMode('admin')}
            className={`px-gutter-md py-1 rounded-sm font-label text-label-md transition-colors cursor-pointer ${
              viewMode === 'admin'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant'
            }`}
          >
            تنظیمات مدیر
          </button>
          <button
            type="button"
            onClick={() => switchMode('customer')}
            className={`px-gutter-md py-1 rounded-sm font-label text-label-md transition-colors cursor-pointer ${
              viewMode === 'customer'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant'
            }`}
          >
            پیش‌نمایش صفحه مشتری
          </button>
        </div>
      }
    >
      {/* VIEW 1: Admin Card-to-Card Settings */}
      <section ref={adminRef} id="view-admin" className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">پیکربندی کارت به کارت</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                شماره کارت و مشخصات حساب مقصد برای پرداخت دستی
              </p>
            </div>
            <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => updateDraft({ enabled: e.target.checked })}
                className="rounded-sm border-light-outline text-light-primary cursor-pointer"
              />
              <span
                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                  draft.enabled
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                {draft.enabled ? 'فعال' : 'غیرفعال'}
              </span>
            </label>
          </header>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              شماره کارت مقصد (۱۶ رقم)
            </span>
            <input
              type="text"
              dir="ltr"
              value={draft.cardNumber}
              onChange={(e) => updateDraft({ cardNumber: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface tracking-wider focus:outline-none focus:border-light-primary"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">نام صاحب حساب</span>
              <input
                type="text"
                value={draft.accountHolder}
                onChange={(e) => updateDraft({ accountHolder: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">نام بانک</span>
              <input
                type="text"
                value={draft.bankName}
                onChange={(e) => updateDraft({ bankName: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                مهلت پرداخت سفارش (دقیقه)
              </span>
              <input
                type="number"
                min={5}
                value={draft.timeoutMinutes}
                onChange={(e) =>
                  updateDraft({ timeoutMinutes: Number(e.target.value) || 30 })
                }
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md tabular-nums focus:outline-none focus:border-light-primary"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">پشتیبانی تلگرام</span>
              <input
                type="text"
                dir="ltr"
                value={draft.telegramSupport}
                onChange={(e) => updateDraft({ telegramSupport: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
              />
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              دستور پرداخت نمایشی به مشتری
            </span>
            <textarea
              rows={2}
              value={draft.instructions}
              onChange={(e) => updateDraft({ instructions: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              void handleSavePayment();
            }}
            disabled={savingPayment}
            className="w-full py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingPayment ? 'در حال ذخیره...' : 'ذخیره تنظیمات پرداخت'}
          </button>
        </article>

        {/* Live Card Preview */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-light-on-surface">پیش‌نمایش کارت مقصد</h2>
          <div className="rounded-lg bg-light-primary text-light-on-primary p-gutter-xl flex flex-col gap-gutter-xl">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-lg">{draft.bankName}</span>
              <span className="font-mono text-mono-sm text-light-inverse-primary">ALIMODES</span>
            </div>
            <p dir="ltr" className="font-mono text-headline-md text-center tracking-widest tabular-nums">
              {formattedCardPreview}
            </p>
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md">به نام: {draft.accountHolder}</span>
              <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-lowest/15 font-label text-label-sm">
                کارت به کارت رسمی
              </span>
            </div>
          </div>
          <div className="p-gutter-md rounded-md bg-warning-container text-on-warning-container font-body text-body-sm">
            توجه امنیتی: تغییر شماره کارت مقصد فقط روی سفارش‌های جدید اعمال می‌شود و سفارش‌های در انتظار قبلی تغییر نمی‌کنند.
          </div>
        </article>
      </section>

      {/* VIEW 2: Customer Checkout & Receipt Upload Flow */}
      <section
        ref={customerRef}
        id="view-customer"
        className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-col items-center text-center gap-gutter-sm">
          <div className="w-10 h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center">
            <span className="material-symbols-outlined text-title-lg text-light-on-surface" aria-hidden="true">
              verified_user
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            تکمیل پرداخت سفارش (نمای مشتری)
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            رسید پرداخت و شماره پیگیری را ثبت کنید تا سفارش برای تایید مدیر بررسی شود.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
            <span className="px-gutter-md py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
              ۱. سفارش ثبت شد
            </span>
            <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">
              chevron_left
            </span>
            <span className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-md">
              ۲. پرداخت و ارسال رسید
            </span>
            <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">
              chevron_left
            </span>
            <span className="px-gutter-md py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant font-label text-label-md">
              ۳. تایید مدیر
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          {/* Order Summary Column */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-title text-title-lg text-light-on-surface">خلاصه سفارش</h3>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low flex flex-col items-center gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                مبلغ دقیق قابل پرداخت
              </span>
              <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                {formatToman(previewAmount)}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(String(previewAmount), 'amount')}
                className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface underline cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  content_copy
                </span>
                <span>{copiedFlag === 'amount' ? 'کپی شد!' : 'کپی مبلغ'}</span>
              </button>
            </div>
            <div className="flex items-center justify-between text-body-sm border-b border-light-outline-variant pb-gutter-sm">
              <span className="text-light-on-surface-variant">شماره سفارش</span>
              <span className="font-mono text-mono-sm text-light-on-surface">
                {submittedOrderId ?? '#ALM-1085'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <SafeImage
                  src={previewProduct?.mainImage ?? ''}
                  alt={previewProduct?.mainImageAlt ?? 'قالب استودیو مینیمال'}
                  fallbackLabel="TPL"
                  className="w-12 h-9 rounded-sm object-cover border border-light-outline-variant"
                />
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-light-on-surface">
                    {previewProduct?.name ?? 'قالب فروشگاهی مینیمال'}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    تعداد: {toPersianDigits(1)}
                  </span>
                </div>
              </div>
              <span className="font-body text-body-sm text-light-on-surface tabular-nums whitespace-nowrap">
                {formatToman(previewAmount, true)}
              </span>
            </div>
            <div className="flex flex-col gap-1 border-t border-light-outline-variant pt-gutter-sm text-body-sm">
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">تخفیف</span>
                <span className="tabular-nums">۰ تومان</span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">هزینه ارسال</span>
                <span className="tabular-nums">۰ تومان (تحویل آنلاین)</span>
              </div>
            </div>
          </article>

          {/* Card Info + Receipt Upload */}
          <div className="lg:col-span-2 flex flex-col gap-gutter-lg">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-lg text-light-on-surface">کارت مقصد پرداخت</h3>
                <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm">
                  اطلاعات رسمی فروشگاه
                </span>
              </div>
              <div className="rounded-lg bg-light-primary text-light-on-primary p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md">{draft.bankName}</span>
                  <span className="font-body text-body-sm text-light-inverse-primary">
                    به نام: {draft.accountHolder}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span dir="ltr" className="font-mono text-headline-md tracking-widest tabular-nums">
                    {formattedCardPreview}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(draft.cardNumber.replace(/\s+/g, ''), 'card')}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-md bg-light-surface-container-lowest text-light-on-surface font-label text-label-md cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      content_copy
                    </span>
                    <span>{copiedFlag === 'card' ? 'کپی شد!' : 'کپی کارت'}</span>
                  </button>
                </div>
              </div>
              <div className="p-gutter-sm rounded-md bg-warning-container text-on-warning-container font-body text-body-sm">
                پرداخت خارج از سایت انجام می‌شود. ارسال تصویر رسید به معنی تایید قطعی دریافت وجه نیست و تایید نهایی پس از بررسی واریز توسط مدیر انجام می‌شود.
              </div>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-title text-title-lg text-light-on-surface">
                ثبت تصویر رسید و شماره پیگیری
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs sm:col-span-2 cursor-pointer">
                  <span className="font-label text-label-md text-light-on-surface">
                    ارسال تصویر اسکرین‌شات / فیش پرداخت (JPEG یا PNG)
                  </span>
                  <div className="border border-dashed border-light-outline rounded-md p-gutter-md bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-md">
                    <div className="flex items-center gap-gutter-sm">
                      <span
                        className="material-symbols-outlined text-title-lg text-light-on-surface-variant"
                        aria-hidden="true"
                      >
                        upload_file
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {receiptFileName || 'فایلی انتخاب نشده است (حداکثر ۵ مگابایت)'}
                      </span>
                    </div>
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={handleFileChange}
                      className="text-body-sm"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                  <span className="font-label text-label-md text-light-on-surface">
                    شماره پیگیری تراکنش
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="مثال: 492817365"
                    className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  void handleSubmitCustomerReceipt();
                }}
                disabled={submittingReceipt}
                className="w-full py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-50"
              >
                {submittingReceipt ? 'در حال ثبت...' : 'ثبت نهایی خرید و ارسال فیش'}
              </button>

              {submittedOrderId && (
                <div
                  role="status"
                  className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-start justify-between gap-gutter-sm"
                >
                  <div className="flex items-start gap-gutter-sm">
                    <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
                      check_circle
                    </span>
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-lg">
                        فیش پرداخت و شماره پیگیری شما ثبت شد
                      </span>
                      <span className="font-body text-body-sm">
                        خرید شما در حال بررسی است و به بخش سفارش‌ها ({submittedOrderId}) اضافه شد.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('admin-orders')}
                    className="px-gutter-sm py-1 rounded-sm bg-light-surface-container-lowest text-light-on-surface font-label text-label-md shrink-0 cursor-pointer"
                  >
                    مشاهده در سفارش‌ها
                  </button>
                </div>
              )}
            </article>
          </div>
        </div>
      </section>
    </AdminLayout>
  );
};
