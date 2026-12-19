import React, { useEffect, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { IMAGES } from '../../data/seedData';
import { StoreSettings } from '../../types';
import { formatToman, toPersianDigits } from '../../utils/formatters';

type SetTabId =
  | 'general'
  | 'orders'
  | 'shipping'
  | 'payment'
  | 'customer'
  | 'display'
  | 'telegram'
  | 'seo';

export const AdminSettings: React.FC = () => {
  const {
    storeSettings,
    updateStoreSettings,
    settingsSectionAnchor,
    setSettingsSectionAnchor,
    notify,
  } = useStore();

  const [draft, setDraft] = useState<StoreSettings>(storeSettings);
  const lastSyncedRef = useRef<StoreSettings>(storeSettings);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<SetTabId>(
    settingsSectionAnchor === 'seo'
      ? 'seo'
      : settingsSectionAnchor === 'telegram'
      ? 'telegram'
      : 'general'
  );

  const tabs: { id: SetTabId; label: string }[] = [
    { id: 'general', label: 'تنظیمات عمومی' },
    { id: 'orders', label: 'سفارش‌ها' },
    { id: 'shipping', label: 'ارسال' },
    { id: 'payment', label: 'پرداخت' },
    { id: 'customer', label: 'حساب مشتری' },
    { id: 'display', label: 'نمایش فروشگاه' },
    { id: 'telegram', label: 'تلگرام' },
    { id: 'seo', label: 'SEO' },
  ];

  // Hydrate from asynchronously loaded settings unless the admin has unsaved edits.
  useEffect(() => {
    const hasUnsavedEdits =
      JSON.stringify(draft) !== JSON.stringify(lastSyncedRef.current);
    if (!hasUnsavedEdits && JSON.stringify(storeSettings) !== JSON.stringify(draft)) {
      setDraft(storeSettings);
    }
    lastSyncedRef.current = storeSettings;
  }, [storeSettings]);

  useEffect(() => {
    if (settingsSectionAnchor === 'seo') {
      setActiveTab('seo');
      document.getElementById('set-seo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setSettingsSectionAnchor(null);
    } else if (settingsSectionAnchor === 'telegram') {
      setActiveTab('telegram');
      document.getElementById('telegram')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setSettingsSectionAnchor(null);
    }
  }, [settingsSectionAnchor, setSettingsSectionAnchor]);

  const handleTabClick = (tabId: SetTabId) => {
    setActiveTab(tabId);
    const idMap: Record<SetTabId, string> = {
      general: 'set-general',
      orders: 'set-summary',
      shipping: 'set-summary',
      payment: 'set-general',
      customer: 'set-summary',
      display: 'set-summary',
      telegram: 'telegram',
      seo: 'set-seo',
    };
    const el = document.getElementById(idMap[tabId]);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSaveAll = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateStoreSettings(draft);
      lastSyncedRef.current = draft;
      notify('تمام تنظیمات فروشگاه و SEO با موفقیت ذخیره شد.', 'success');
    } catch (err: any) {
      notify(err?.message || 'خطا در ذخیره تنظیمات', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="تنظیمات فروشگاه و SEO"
      subtitle="پیکربندی عمومی، ارسال، درگاه بانکی، تلگرام و بهینه‌سازی موتور جستجو"
      headerActions={
        <button
          type="button"
          onClick={() => {
            void handleSaveAll();
          }}
          disabled={saving}
          className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-50"
        >
          {saving ? 'در حال ذخیره...' : 'ذخیره تمام تنظیمات'}
        </button>
      }
    >
      {/* Settings Tabs */}
      <nav
        aria-label="تب‌های تنظیمات"
        className="flex items-center gap-gutter-xs overflow-x-auto pb-1 border-b border-light-outline-variant"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              className={`px-gutter-md py-gutter-sm rounded-md font-label text-label-md whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* General + Telegram + Payment Overview Grid */}
      <section id="set-general" className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        {/* GENERAL */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-light-on-surface">
            تنظیمات عمومی (General)
          </h2>
          <div className="flex items-center gap-gutter-md">
            <SafeImage
              src={IMAGES.logo}
              alt="لوگوی ALIMODES"
              fallbackLabel="AL"
              className="w-14 h-14 rounded-md object-cover border border-light-outline-variant"
            />
            <button
              type="button"
              onClick={() => notify('لوگوی پیش‌فرض ALIMODES فعال است.', 'info')}
              className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
            >
              تغییر لوگو
            </button>
          </div>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">نام فروشگاه</span>
            <input
              type="text"
              value={draft.storeName}
              onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">اطلاعات تماس</span>
            <input
              type="text"
              value={draft.contactInfo}
              onChange={(e) => setDraft({ ...draft, contactInfo: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">واحد پول</span>
            <select
              value={draft.currency}
              onChange={(e) =>
                setDraft({ ...draft, currency: e.target.value as 'IRT' | 'IRR' })
              }
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            >
              <option value="IRT">تومان (IRT)</option>
              <option value="IRR">ریال</option>
            </select>
          </label>
        </article>

        {/* PAYMENT + TELEGRAM */}
        <div className="flex flex-col gap-gutter-lg">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">پرداخت (Payment)</h2>
              <span className="px-gutter-sm py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
                آماده اتصال
              </span>
            </header>
            <label className="flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low cursor-pointer">
              <div>
                <span className="font-label text-label-lg text-light-on-surface block">
                  درگاه بانکی
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Provider: شاپرک / زرین‌پال (بدون نمایش کلید حساس)
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.gatewayEnabled}
                onChange={(e) => setDraft({ ...draft, gatewayEnabled: e.target.checked })}
                aria-label="فعال‌سازی درگاه بانکی"
                className="rounded-sm border-light-outline text-light-primary cursor-pointer"
              />
            </label>
          </article>

          <article
            id="telegram"
            className={`bg-light-surface-container-lowest border rounded-lg p-gutter-lg flex flex-col gap-gutter-md ${
              activeTab === 'telegram' ? 'border-light-primary' : 'border-light-outline-variant'
            }`}
          >
            <h2 className="font-title text-title-lg text-light-on-surface">تلگرام (Telegram)</h2>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                لینک خرید و پشتیبانی تلگرام
              </span>
              <input
                type="text"
                dir="ltr"
                value={draft.telegramLink}
                onChange={(e) => setDraft({ ...draft, telegramLink: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
              />
            </label>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              تغییر این لینک، تمام دکمه‌های خرید از تلگرام در فروشگاه را به‌روزرسانی می‌کند.
            </p>
          </article>
        </div>
      </section>

      {/* SEO Section */}
      <section
        id="set-seo"
        className={`bg-light-surface-container-lowest border rounded-lg p-gutter-lg flex flex-col gap-gutter-md ${
          activeTab === 'seo' ? 'border-light-primary' : 'border-light-outline-variant'
        }`}
      >
        <h2 className="font-title text-title-lg text-light-on-surface">تنظیمات جامع SEO</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Homepage SEO Title</span>
            <input
              type="text"
              value={draft.seoHomeTitle}
              onChange={(e) => setDraft({ ...draft, seoHomeTitle: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Canonical URL</span>
            <input
              type="url"
              dir="ltr"
              value={draft.canonicalUrl}
              onChange={(e) => setDraft({ ...draft, canonicalUrl: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs md:col-span-2">
            <span className="font-label text-label-md text-light-on-surface">Meta Description</span>
            <textarea
              rows={2}
              value={draft.metaDescription}
              onChange={(e) => setDraft({ ...draft, metaDescription: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Open Graph Title &amp; Image
            </span>
            <input
              type="text"
              value={draft.ogTitleImage}
              onChange={(e) => setDraft({ ...draft, ogTitleImage: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Product SEO Defaults
            </span>
            <input
              type="text"
              value={draft.productSeoTemplate}
              onChange={(e) => setDraft({ ...draft, productSeoTemplate: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Category SEO</span>
            <input
              type="text"
              value={draft.categorySeoTemplate}
              onChange={(e) => setDraft({ ...draft, categorySeoTemplate: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Slug Settings</span>
            <input
              type="text"
              dir="ltr"
              value={draft.slugPattern}
              onChange={(e) => setDraft({ ...draft, slugPattern: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Alt Text Defaults</span>
            <input
              type="text"
              value={draft.altTextTemplate}
              onChange={(e) => setDraft({ ...draft, altTextTemplate: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low cursor-pointer">
            <span className="font-label text-label-md text-light-on-surface">
              Search Visibility (ایندکس گوگل فعال)
            </span>
            <input
              type="checkbox"
              checked={draft.searchVisibility}
              onChange={(e) => setDraft({ ...draft, searchVisibility: e.target.checked })}
              className="rounded-sm border-light-outline text-light-primary cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* Additional Settings Summary Cards */}
      <section id="set-summary" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-md text-light-on-surface">ارسال (Shipping)</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            روش ارسال: {draft.shippingMethod}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            هزینه ارسال: {formatToman(draft.shippingCost)} • سقف رایگان:{' '}
            {formatToman(draft.freeShippingThreshold)}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            زمان تحویل: {draft.deliveryTiming}
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-md text-light-on-surface">حساب مشتری</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            ثبت‌نام با موبایل / ایمیل: فعال
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            مشاهده تاریخچه سفارش‌ها و دانلود مجدد: فعال
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-md text-light-on-surface">نمایش فروشگاه</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            تعداد محصول در صفحه: {toPersianDigits(draft.perPageCount)}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            ترتیب پیش‌فرض: {draft.defaultSort} • نمایش وضعیت موجودی:{' '}
            {draft.showStockStatus ? 'بله' : 'خیر'}
          </p>
        </article>
      </section>
    </AdminLayout>
  );
};
