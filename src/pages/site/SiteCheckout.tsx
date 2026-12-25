import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { SafeImage } from '../../components/SafeImage';
import { formatToman, toPersianDigits } from '../../utils/formatters';
import { resolveTelegramUrl } from '../../utils/telegram';

type CheckoutStep = 1 | 2 | 3;

interface ConfirmedReceipt {
  orderId: string;
  customerName: string;
  customerPhone: string;
  province: string;
  city: string;
  address: string;
  deliveryMethod: string;
  paymentMethod: 'card' | 'gateway';
  trackingNumber: string;
  totalAmount: number;
  items: { name: string; model: string; quantity: number; unitPrice: number }[];
}

export const SiteCheckout: React.FC = () => {
  const {
    products,
    cart,
    updateCartQty,
    removeFromCart,
    clearCart,
    paymentSettings,
    storeSettings,
    discounts,
    createOrder,
    navigate,
    notify,
  } = useStore();

  const [step, setStep] = useState<CheckoutStep>(1);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Discount state
  const [discountInput, setDiscountInput] = useState('');
  const [appliedDiscountCode, setAppliedDiscountCode] = useState<string | null>(null);
  const [promoDiscountAmount, setPromoDiscountAmount] = useState<number>(0);

  // Step 2: Shipping & Customer info
  const [customerName, setCustomerName] = useState('پرهام نامدار');
  const [customerPhone, setCustomerPhone] = useState('09123456789');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState('تهران');
  const [address, setAddress] = useState('خیابان ولیعصر، بالاتر از میدان ونک، برج نگین، طبقه ۵، واحد ۱۲');
  const [postalCode, setPostalCode] = useState('1968634521');
  const [orderNote, setOrderNote] = useState('لطفاً قبل از ارسال و تحویل نهایی هماهنگ شود.');
  const [deliveryOption, setDeliveryOption] = useState<'instant' | 'setup'>('instant');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'gateway'>('card');

  // Card-to-Card Receipt state
  const [trackingNumber, setTrackingNumber] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Step 3: Confirmed order state
  const [confirmed, setConfirmed] = useState<ConfirmedReceipt | null>(null);

  const detailedCart = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        return {
          ...item,
          product,
          unitPrice: product.discountPrice ?? product.price,
          originalUnitPrice: product.price,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, products]);

  const totalItemsCount = detailedCart.reduce((acc, i) => acc + i.quantity, 0);
  const rawOriginalSum = detailedCart.reduce(
    (acc, i) => acc + i.originalUnitPrice * i.quantity,
    0
  );
  const catalogDiscountSum = detailedCart.reduce(
    (acc, i) => acc + (i.originalUnitPrice - i.unitPrice) * i.quantity,
    0
  );
  const subtotalAfterCatalog = rawOriginalSum - catalogDiscountSum;
  const totalSavings = catalogDiscountSum + promoDiscountAmount;
  const finalAmount = Math.max(0, subtotalAfterCatalog - promoDiscountAmount);

  const handleApplyDiscount = () => {
    const code = discountInput.trim().toUpperCase();
    if (!code) {
      notify('لطفاً کد تخفیف را وارد کنید.', 'error');
      return;
    }
    const found = discounts.find(
      (d) => d.code.toUpperCase() === code && d.status === 'active'
    );
    if (!found) {
      notify('کد تخفیف معتبر نیست یا منقضی شده است.', 'error');
      return;
    }
    const calc =
      found.type === 'percentage'
        ? Math.min(Math.round((subtotalAfterCatalog * found.value) / 100), found.maxDiscount)
        : found.value;
    setAppliedDiscountCode(found.code);
    setPromoDiscountAmount(calc);
    notify(`کد تخفیف ${found.code} با موفقیت اعمال شد.`, 'success');
  };

  const handleRemoveDiscount = () => {
    setAppliedDiscountCode(null);
    setPromoDiscountAmount(0);
    setDiscountInput('');
  };

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    notify('در حافظه کپی شد.', 'info');
    setTimeout(() => setCopiedKey(null), 1200);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGoToStep2 = () => {
    if (detailedCart.length === 0) {
      notify('سبد خرید شما خالی است. ابتدا یک قالب انتخاب کنید.', 'error');
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async () => {
    if (submittingOrder) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      notify('لطفاً نام و شماره تلفن همراه گیرنده را وارد کنید.', 'error');
      return;
    }
    if (paymentMethod === 'card' && !trackingNumber.trim()) {
      notify('لطفاً شماره پیگیری تراکنش کارت به کارت را وارد کنید.', 'error');
      return;
    }

    const gatewayRef = `ZP-${Math.floor(1086 + Math.random() * 900)}94`;
    const tracking = paymentMethod === 'card' ? trackingNumber.trim() : gatewayRef;
    const deliveryTitle =
      deliveryOption === 'instant'
        ? 'تحویل آنی دیجیتال آلیمُدز (ایمیل و پنل)'
        : 'نصب و راه‌اندازی اختصاصی روی هاست شما';

    const combinedProductNames = detailedCart
      .map((i) => (i.quantity > 1 ? `${i.product.name} (${toPersianDigits(i.quantity)}x)` : i.product.name))
      .join(' + ');

    setSubmittingOrder(true);
    try {
      const created = await createOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: `${province}، ${city}، ${address}`,
        productName: combinedProductNames || 'قالب فروشگاهی آلیمُدز',
        quantity: totalItemsCount,
        amount: finalAmount,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۱۵',
        trackingNumber: tracking,
        destinationCard: paymentSettings.cardNumber,
        receiptFileName:
          paymentMethod === 'card' ? receiptFileName || 'receipt-upload.jpg' : undefined,
        receiptPreviewUrl:
          paymentMethod === 'card'
            ? receiptPreviewUrl || detailedCart[0]?.product.mainImage
            : undefined,
        paymentMethod: paymentMethod === 'card' ? 'کارت به کارت' : 'درگاه پرداخت آنلاین',
        shippingMethod: deliveryTitle,
        // Server-authoritative statuses; the backend ignores client-submitted
        // paymentStatus/orderStatus/shippingStatus and sets them itself.
        paymentStatus: 'pending',
        orderStatus: 'reviewing',
        shippingStatus: 'waiting_approval',
        adminNote: orderNote.trim(),
      });
      // createOrder reports failures via notify and returns null.
      if (!created) return;

      setConfirmed({
        orderId: created.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        province,
        city,
        address,
        deliveryMethod: deliveryTitle,
        paymentMethod,
        trackingNumber: tracking,
        totalAmount: finalAmount,
        items: detailedCart.map((i) => ({
          name: i.product.name,
          model: i.product.model,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
      });

      clearCart();
      setStep(3);
      notify(`سفارش ${created.id} با موفقیت ثبت نهایی شد!`, 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div dir="rtl" className="flex-1 bg-[#F5F7FA] text-light-on-surface px-gutter-lg py-8">
      <div className="max-w-[1280px] mx-auto flex flex-col gap-6">
        {/* Top 3-Step Checkout Stepper (matching reference screenshot) */}
        <nav aria-label="مراحل خرید" className="flex items-center justify-center py-2">
          <ol className="flex items-center gap-3 sm:gap-6">
            {/* Step 1 */}
            <li>
              <button
                type="button"
                onClick={() => step === 2 && setStep(1)}
                disabled={step !== 2}
                className={`flex items-center gap-2 font-label text-label-lg font-bold ${
                  step >= 1 ? 'text-info' : 'text-light-on-surface-variant'
                } ${step === 2 ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums ${
                    step > 1
                      ? 'bg-info text-white'
                      : step === 1
                      ? 'bg-info text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {step > 1 ? (
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      check
                    </span>
                  ) : (
                    '۱'
                  )}
                </span>
                <span className="whitespace-nowrap">سبد خرید</span>
              </button>
            </li>

            <li className={`w-10 sm:w-24 h-0.5 rounded-full ${step >= 2 ? 'bg-info' : 'bg-slate-200'}`} aria-hidden="true" />

            {/* Step 2 */}
            <li className="flex items-center gap-2">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums ${
                  step > 2
                    ? 'bg-info text-white'
                    : step === 2
                    ? 'bg-info text-white'
                    : 'bg-slate-200 text-slate-500'
                }`}
              >
                {step > 2 ? (
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    check
                  </span>
                ) : (
                  '۲'
                )}
              </span>
              <span
                className={`font-label text-label-lg font-bold whitespace-nowrap ${
                  step >= 2 ? 'text-info' : 'text-slate-500'
                }`}
              >
                اطلاعات ارسال و پرداخت
              </span>
            </li>

            <li className={`w-10 sm:w-24 h-0.5 rounded-full ${step >= 3 ? 'bg-info' : 'bg-slate-200'}`} aria-hidden="true" />

            {/* Step 3 */}
            <li className="flex items-center gap-2">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums ${
                  step === 3 ? 'bg-success text-white' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {step === 3 ? (
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    check
                  </span>
                ) : (
                  '۳'
                )}
              </span>
              <span
                className={`font-label text-label-lg font-bold whitespace-nowrap ${
                  step === 3 ? 'text-success' : 'text-slate-500'
                }`}
              >
                تایید نهایی
              </span>
            </li>
          </ol>
        </nav>

        {/* STEP 1: SHOPPING CART (Reference Screenshot 1 Layout) */}
        {step === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Right Column: Cart Items + Guarantee Card */}
            <div className="lg:col-span-8 flex flex-col gap-5">
              <section className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-5 shadow-xs">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <h1 className="font-headline text-headline-md font-extrabold text-slate-900">
                      سبد خرید شما
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-label text-label-md font-bold tabular-nums">
                      {toPersianDigits(totalItemsCount)} کالا
                    </span>
                  </div>
                  {detailedCart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearCart();
                        notify('همه اقلام سبد خرید حذف شدند.', 'info');
                      }}
                      className="inline-flex items-center gap-1.5 text-light-error font-label text-label-md font-bold hover:opacity-80 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        delete_outline
                      </span>
                      <span>حذف همه اقلام</span>
                    </button>
                  )}
                </div>

                {detailedCart.length === 0 ? (
                  <div className="py-12 flex flex-col items-center text-center gap-4">
                    <span className="material-symbols-outlined text-[48px] text-slate-300" aria-hidden="true">
                      shopping_bag
                    </span>
                    <div className="flex flex-col gap-1">
                      <h2 className="font-title text-title-lg font-extrabold text-slate-800">
                        سبد خرید شما خالی است
                      </h2>
                      <p className="font-body text-body-sm text-slate-500">
                        می‌توانید از بخش قالب‌ها و نمونه‌کارها، قالب مورد نظر خود را به سبد اضافه کنید.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('site-work')}
                      className="px-6 py-2.5 rounded-xl bg-info text-white font-label text-label-lg font-bold hover:opacity-95 cursor-pointer"
                    >
                      مشاهده و انتخاب قالب‌ها
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {detailedCart.map(({ product, quantity, unitPrice }) => (
                      <li
                        key={product.id}
                        className="py-5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-4">
                          <SafeImage
                            src={product.mainImage}
                            alt={product.mainImageAlt}
                            fallbackLabel={product.model}
                            className="w-20 h-20 rounded-xl object-cover border border-slate-200 bg-slate-50 shrink-0"
                          />
                          <div className="flex flex-col gap-1">
                            <h2 className="font-title text-title-md font-black text-slate-900">
                              {product.name}
                            </h2>
                            <span className="font-mono text-mono-sm text-slate-400">
                              {product.model} · SKU: {product.sku}
                            </span>
                            <span className="font-body text-body-sm font-bold text-slate-600">
                              دسته‌بندی: {product.category} · نسخه کامل تجاری
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-5">
                          {/* Quantity Stepper */}
                          <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, 1)}
                              aria-label="افزایش تعداد"
                              className="w-6 h-6 rounded-md flex items-center justify-center text-slate-700 hover:bg-white cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                add
                              </span>
                            </button>
                            <span className="font-label text-label-lg font-extrabold text-slate-900 tabular-nums min-w-5 text-center">
                              {toPersianDigits(quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, -1)}
                              aria-label="کاهش تعداد"
                              className="w-6 h-6 rounded-md flex items-center justify-center text-slate-700 hover:bg-white cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                {quantity <= 1 ? 'delete_outline' : 'remove'}
                              </span>
                            </button>
                          </div>

                          {/* Item Price */}
                          <div className="flex flex-col items-end min-w-[115px]">
                            <span className="font-headline text-title-lg font-black text-slate-900 tabular-nums">
                              {toPersianDigits((unitPrice * quantity).toLocaleString('en-US'))}
                            </span>
                            <span className="font-body text-label-sm text-slate-500">تومان</span>
                          </div>

                          {/* Remove item */}
                          <button
                            type="button"
                            onClick={() => removeFromCart(product.id)}
                            aria-label={`حذف ${product.name}`}
                            className="w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:text-light-error hover:border-light-error/40 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                              delete_outline
                            </span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Guarantee Banner Card (matching reference screenshot) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-center gap-4 shadow-xs">
                <div className="w-11 h-11 rounded-xl bg-info-container text-info flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    verified_user
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-title text-title-md font-extrabold text-slate-900">
                    ضمانت ۷ روزه پشتیبانی و اصالت سورس کد آلیمُدز
                  </h2>
                  <p className="font-body text-body-sm text-slate-500">
                    تمامی قالب‌ها با لایسنس معتبر، فایل کامل نصب، راهنمای فارسی و فاکتور رسمی ارائه می‌شوند.
                  </p>
                </div>
              </section>
            </div>

            {/* Left Column: Summary & Settlement Sidebar */}
            <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-5 shadow-xs lg:sticky lg:top-24">
              <h2 className="font-headline text-title-lg font-black text-slate-900 text-center">
                خلاصه و تسویه حساب
              </h2>

              {/* Free Delivery Status Box */}
              <div className="rounded-xl bg-info-container/40 border border-info/15 p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-info" aria-hidden="true">
                      local_shipping
                    </span>
                    <span>تحویل آنی و رایگان سفارش</span>
                  </span>
                  <span className="text-info">فعال شد</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-info/20 overflow-hidden">
                  <div className="h-full w-full bg-info rounded-full" />
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="flex flex-col gap-3 text-sm border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">
                    جمع اقلام ({toPersianDigits(totalItemsCount)} کالا):
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatToman(rawOriginalSum)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">سود شما از خرید (تخفیف ویژه):</span>
                  <span className="font-bold text-light-error tabular-nums" dir="ltr">
                    -{formatToman(totalSavings)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">هزینه بسته‌بندی و تحویل آنلاین:</span>
                  <span className="font-bold text-success">رایگان</span>
                </div>
              </div>

              {/* Final Amount */}
              <div className="flex items-center justify-between">
                <span className="font-title text-title-md font-extrabold text-slate-900">
                  مبلغ نهایی:
                </span>
                <span className="font-headline text-[24px] font-black text-info tabular-nums">
                  {formatToman(finalAmount)}
                </span>
              </div>

              {/* Discount Input */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="کد تخفیف دارید؟ (مثلاً ALIMODES20)"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-body text-body-sm text-slate-900 focus:outline-none focus:border-info"
                  />
                  <button
                    type="button"
                    onClick={handleApplyDiscount}
                    className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-label text-label-md font-bold transition-colors cursor-pointer"
                  >
                    اعمال
                  </button>
                </div>

                {appliedDiscountCode && (
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-info-container/70 text-on-info-container font-label text-label-md font-bold">
                    <span>کد اعمال شده: {appliedDiscountCode}</span>
                    <button
                      type="button"
                      onClick={handleRemoveDiscount}
                      className="text-light-error hover:underline text-xs font-bold cursor-pointer"
                    >
                      حذف کد
                    </button>
                  </div>
                )}
              </div>

              {/* Primary & Telegram Buttons */}
              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleGoToStep2}
                  className="w-full py-3.5 rounded-xl bg-info hover:bg-blue-700 text-white font-label text-label-lg font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>تکمیل اطلاعات و ثبت سفارش</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>

                <a
                  href={resolveTelegramUrl(storeSettings.telegramLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-label text-label-md font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    send
                  </span>
                  <span>خرید آنی از طریق ربات تلگرام</span>
                </a>
              </div>
            </aside>
          </div>
        )}

        {/* STEP 2: SHIPPING, RECIPIENT INFO & PAYMENT (Reference Screenshot 2 Layout) */}
        {step === 2 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Right Column: Recipient Form + Delivery Method + Card-to-Card / Gateway */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* Recipient Address & Profile Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[22px] text-info" aria-hidden="true">
                      local_shipping
                    </span>
                    <h1 className="font-headline text-title-lg font-black text-slate-900">
                      نشانی و مشخصات گیرنده سفارش
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="font-label text-label-md font-bold text-info hover:underline cursor-pointer"
                  >
                    ویرایش سبد خرید
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md font-bold text-slate-700">
                      نام و نام خانوادگی گیرنده
                    </span>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-body text-body-md font-bold text-slate-900 focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md font-bold text-slate-700">
                      شماره تلفن همراه (جهت پیامک رهگیری)
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-mono-md font-bold text-slate-900 text-right focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md font-bold text-slate-700">استان</span>
                    <input
                      type="text"
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-body text-body-md font-bold text-slate-900 focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md font-bold text-slate-700">شهر</span>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-body text-body-md font-bold text-slate-900 focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="font-label text-label-md font-bold text-slate-700">
                      نشانی دقیق پستی (یا ایمیل ارسال سورس و لایسنس)
                    </span>
                    <textarea
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-body text-body-md font-bold text-slate-900 focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md font-bold text-slate-700">
                      کد پستی ۱۰ رقمی
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-mono-md font-bold text-slate-900 text-right focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md font-bold text-slate-700">
                      یادداشت سفارش (اختیاری)
                    </span>
                    <input
                      type="text"
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-body text-body-md font-bold text-slate-900 focus:outline-none focus:border-info focus:bg-white"
                    />
                  </label>
                </div>
              </section>

              {/* Delivery Method Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-4 shadow-xs">
                <h2 className="font-headline text-title-lg font-black text-slate-900">
                  روش تحویل سفارش
                </h2>

                <div className="flex flex-col gap-3">
                  <label
                    className={`flex items-center justify-between gap-4 p-4 rounded-xl border-2 cursor-pointer transition-colors ${
                      deliveryOption === 'instant'
                        ? 'border-info bg-info-container/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="delivery"
                        checked={deliveryOption === 'instant'}
                        onChange={() => setDeliveryOption('instant')}
                        className="text-info focus:ring-info"
                      />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md font-extrabold text-slate-900">
                          تحویل اکسپرس دیجیتال آلیمُدز (ارسال آنی لینک و لایسنس)
                        </span>
                        <span className="font-body text-body-sm text-slate-600">
                          تحویل فوق‌سریع در همان روز، کمتر از ۳ ساعت پس از تایید پرداخت
                        </span>
                      </div>
                    </div>
                    <span className="font-label text-label-md font-extrabold text-info shrink-0">
                      رایگان
                    </span>
                  </label>

                  <label
                    className={`flex items-center justify-between gap-4 p-4 rounded-xl border-2 cursor-pointer transition-colors ${
                      deliveryOption === 'setup'
                        ? 'border-info bg-info-container/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="delivery"
                        checked={deliveryOption === 'setup'}
                        onChange={() => setDeliveryOption('setup')}
                        className="text-info focus:ring-info"
                      />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md font-extrabold text-slate-900">
                          نصب و راه‌اندازی کامل روی دامنه و سرور شما (سراسر کشور)
                        </span>
                        <span className="font-body text-body-sm text-slate-600">
                          پیکربندی کامل فروشگاه و پنل مدیریت توسط تیم فنی آلیمُدز
                        </span>
                      </div>
                    </div>
                    <span className="font-label text-label-md font-extrabold text-success shrink-0">
                      رایگان
                    </span>
                  </label>
                </div>
              </section>

              {/* Payment Method & Card-to-Card Receipt Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-5 shadow-xs">
                <h2 className="font-headline text-title-lg font-black text-slate-900">
                  روش پرداخت
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`p-4 rounded-xl border-2 text-right flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      paymentMethod === 'card'
                        ? 'border-info bg-info-container/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-title-md font-extrabold text-slate-900">
                        کارت به کارت بانکی
                      </span>
                      <span className="font-body text-label-md text-slate-600">
                        واریز به کارت رسمی و ارسال رسید
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-info" aria-hidden="true">
                      credit_card
                    </span>
                  </button>

                  {storeSettings.gatewayEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('gateway')}
                      className={`p-4 rounded-xl border-2 text-right flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        paymentMethod === 'gateway'
                          ? 'border-info bg-info-container/40'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="font-title text-title-md font-extrabold text-slate-900">
                          درگاه پرداخت آنلاین شاپرک
                        </span>
                        <span className="font-body text-label-md text-slate-600">
                          پرداخت سریع و تایید خودکار آنی
                        </span>
                      </div>
                      <span className="material-symbols-outlined text-success" aria-hidden="true">
                        lock
                      </span>
                    </button>
                  )}
                </div>

                {paymentMethod === 'card' && (
                  <div className="flex flex-col gap-4 pt-2 border-t border-slate-100">
                    {/* Destination Card Preview */}
                    <div className="rounded-xl bg-light-primary text-light-on-primary p-5 flex flex-col gap-4">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md font-bold">
                          {paymentSettings.bankName}
                        </span>
                        <span className="font-body text-body-sm text-light-inverse-primary">
                          به نام: {paymentSettings.accountHolder}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span dir="ltr" className="font-mono text-headline-md tracking-widest tabular-nums font-bold">
                          {paymentSettings.cardNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(paymentSettings.cardNumber.replace(/\s+/g, ''), 'card')
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-slate-900 font-label text-label-md font-bold cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            content_copy
                          </span>
                          <span>{copiedKey === 'card' ? 'کپی شد!' : 'کپی کارت'}</span>
                        </button>
                      </div>
                    </div>

                    <p className="p-3.5 rounded-xl bg-warning-container text-on-warning-container font-body text-body-sm font-medium">
                      {paymentSettings.instructions}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md font-bold text-slate-700">
                          شماره پیگیری تراکنش
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                          placeholder="مثال: 492817365"
                          className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-mono-md font-bold text-slate-900 focus:outline-none focus:border-info focus:bg-white"
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md font-bold text-slate-700">
                          تصویر رسید پرداخت (JPEG یا PNG)
                        </span>
                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 flex items-center justify-between gap-2">
                          <span className="font-body text-xs text-slate-600 truncate">
                            {receiptFileName || 'انتخاب فایل رسید...'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={handleFileChange}
                            className="text-xs max-w-[140px]"
                          />
                        </div>
                      </label>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Left Column: Final Invoice Card (matching reference screenshot 2) */}
            <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-5 shadow-xs lg:sticky lg:top-24">
              <h2 className="font-headline text-title-lg font-black text-slate-900 text-center">
                فاکتور نهایی خرید
              </h2>

              <ul className="flex flex-col gap-3 border-b border-slate-100 pb-4">
                {detailedCart.map(({ product, quantity, unitPrice }) => (
                  <li key={product.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-bold text-slate-800 truncate">
                      {product.name} ({toPersianDigits(quantity)}x)
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatToman(unitPrice * quantity, true)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col gap-2.5 text-sm border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">جمع اقلام:</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatToman(rawOriginalSum)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">تخفیف اعمال شده:</span>
                  <span className="font-bold text-light-error tabular-nums" dir="ltr">
                    -{formatToman(totalSavings)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">هزینه ارسال:</span>
                  <span className="font-bold text-success">رایگان</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-title text-title-md font-extrabold text-slate-900">
                  مبلغ نهایی:
                </span>
                <span className="font-headline text-[24px] font-black text-info tabular-nums">
                  {formatToman(finalAmount)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  void handleFinalSubmit();
                }}
                disabled={submittingOrder}
                className="w-full py-3.5 rounded-xl bg-info hover:bg-blue-700 text-white font-label text-label-lg font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  lock
                </span>
                <span>
                  {submittingOrder ? 'در حال ثبت سفارش...' : 'پرداخت امن و ثبت نهایی سفارش'}
                </span>
              </button>

              <p className="font-body text-[11px] text-slate-500 text-center leading-relaxed">
                اطلاعات پرداخت شما از طریق پروتکل رمزنگاری شده ۲۵۶ بیتی محافظت می‌شود.
              </p>
            </aside>
          </div>
        )}

        {/* STEP 3: FINAL CONFIRMATION */}
        {step === 3 && confirmed && (
          <section className="max-w-2xl w-full mx-auto bg-white rounded-2xl border border-slate-200/80 p-8 flex flex-col items-center text-center gap-6 shadow-xs">
            <div className="w-16 h-16 rounded-full bg-success-container text-success flex items-center justify-center">
              <span className="material-symbols-outlined text-[36px]" aria-hidden="true">
                check_circle
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <h1 className="font-headline text-headline-lg font-black text-slate-900">
                سفارش شما با موفقیت ثبت نهایی شد!
              </h1>
              <p className="font-body text-body-md font-medium text-slate-600">
                {confirmed.paymentMethod === 'card'
                  ? 'فیش پرداخت و شماره پیگیری شما دریافت شد و در انتظار تایید مدیر قرار گرفت.'
                  : 'پرداخت آنلاین شما تایید شد و لینک دانلود فایل‌ها آماده تحویل است.'}
              </p>
            </div>

            <div className="w-full rounded-xl bg-slate-50 border border-slate-200 p-5 flex flex-col gap-3 text-sm text-right">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <span className="text-slate-600 font-bold">کد سفارش</span>
                <span className="font-mono text-mono-md font-extrabold text-info" dir="ltr">
                  {confirmed.orderId}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">نام گیرنده</span>
                <span className="font-bold text-slate-900">{confirmed.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">شماره تماس</span>
                <span className="font-mono font-bold text-slate-900" dir="ltr">
                  {confirmed.customerPhone}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">روش تحویل</span>
                <span className="font-bold text-slate-900">{confirmed.deliveryMethod}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">شماره پیگیری تراکنش</span>
                <span className="font-mono font-bold text-slate-900" dir="ltr">
                  {confirmed.trackingNumber}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
                <span className="font-title font-extrabold text-slate-900">مبلغ پرداختی</span>
                <span className="font-headline text-title-lg font-black text-success tabular-nums">
                  {formatToman(confirmed.totalAmount)}
                </span>
              </div>
            </div>

            <div className="w-full flex flex-col gap-2 text-right">
              <h2 className="font-label text-label-md font-bold text-slate-700">اقلام سفارش:</h2>
              <ul className="flex flex-col gap-2">
                {confirmed.items.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-sm"
                  >
                    <span className="font-bold text-slate-900">
                      {item.name} ({toPersianDigits(item.quantity)} عدد)
                    </span>
                    <span className="font-bold text-slate-700 tabular-nums">
                      {formatToman(item.unitPrice * item.quantity, true)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 w-full pt-2">
              <button
                type="button"
                onClick={() => navigate('site-home')}
                className="flex-1 min-w-[180px] py-3 px-5 rounded-xl border border-slate-300 text-slate-800 font-label text-label-lg font-bold hover:bg-slate-50 cursor-pointer"
              >
                بازگشت به صفحه اصلی
              </button>
              <button
                type="button"
                onClick={() => navigate('admin-orders')}
                className="flex-1 min-w-[180px] py-3 px-5 rounded-xl bg-info text-white font-label text-label-lg font-extrabold hover:bg-blue-700 cursor-pointer"
              >
                مشاهده و تایید در پنل مدیریت
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
