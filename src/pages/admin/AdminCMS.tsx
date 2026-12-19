import React, { useEffect, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SafeImage } from '../../components/SafeImage';
import { useStore } from '../../context/StoreContext';
import { IMAGES } from '../../data/seedData';
import { CMSData, Product } from '../../types';

type CmsTabId = 'hero' | 'camp1' | 'camp2' | 'featured' | 'about' | 'contact' | 'faq' | 'footer';

export const AdminCMS: React.FC = () => {
  const { cms, updateCms, products, saveProduct, inquiries, notify } = useStore();
  const [activeTab, setActiveTab] = useState<CmsTabId>('hero');
  const [draft, setDraft] = useState<CMSData>(cms);
  const lastSyncedCmsRef = useRef<CMSData>(cms);
  const [publishing, setPublishing] = useState(false);

  // Hydrate from asynchronously loaded/updated CMS data without clobbering
  // any unsaved edits the admin has made in the form.
  useEffect(() => {
    const hasUnsavedEdits =
      JSON.stringify(draft) !== JSON.stringify(lastSyncedCmsRef.current);
    if (!hasUnsavedEdits && JSON.stringify(cms) !== JSON.stringify(draft)) {
      setDraft(cms);
    }
    lastSyncedCmsRef.current = cms;
  }, [cms]);

  const tabs: { id: CmsTabId; label: string }[] = [
    { id: 'hero', label: 'Hero' },
    { id: 'camp1', label: 'Campaign اول' },
    { id: 'camp2', label: 'Campaign دوم' },
    { id: 'featured', label: 'محصولات منتخب' },
    { id: 'about', label: 'درباره ما' },
    { id: 'contact', label: 'اطلاعات تماس' },
    { id: 'faq', label: 'FAQ' },
    { id: 'footer', label: 'Footer' },
  ];

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      await updateCms(draft);
      lastSyncedCmsRef.current = draft;
      notify('تغییرات محتوا در فروشگاه و وب‌سایت عمومی منتشر شد.', 'success');
    } catch (err: any) {
      notify(err?.message || 'خطا در انتشار تغییرات محتوا', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleFeatured = async (product: Product, featured: boolean) => {
    try {
      await saveProduct({ ...product, featured });
    } catch {
      // saveProduct already reports the failure via notify; products state
      // remains the source of truth for the checkbox.
    }
  };

  const cycleImage = (field: 'heroImage' | 'campaign2Image') => {
    const gallery = [IMAGES.minimalStudio, IMAGES.portfolioDark, IMAGES.ecommerceMono];
    const currentIdx = gallery.indexOf(draft[field]);
    const nextImg = gallery[(currentIdx + 1) % gallery.length];
    setDraft({ ...draft, [field]: nextImg });
  };

  const addFaqItem = () => {
    setDraft({
      ...draft,
      faqItems: [...draft.faqItems, { q: 'پرسش جدید مشتریان', a: 'پاسخ کامل استودیو ALIMODES' }],
    });
  };

  const removeFaqItem = (index: number) => {
    setDraft({
      ...draft,
      faqItems: draft.faqItems.filter((_, i) => i !== index),
    });
  };

  return (
    <AdminLayout
      title="مدیریت محتوای سایت (CMS)"
      subtitle="ویرایش محتوای صفحات فروشگاه بدون تغییر کد و بدون دستکاری Design System"
      headerActions={
        <button
          type="button"
          onClick={() => {
            void handlePublish();
          }}
          disabled={publishing}
          className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-50"
        >
          {publishing ? 'در حال انتشار...' : 'انتشار تغییرات در فروشگاه'}
        </button>
      }
    >
      {/* Section Switcher Tabs */}
      <nav
        aria-label="بخش‌های قابل مدیریت"
        className="flex items-center gap-gutter-xs overflow-x-auto pb-1 border-b border-light-outline-variant"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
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

      {/* HERO TAB */}
      {activeTab === 'hero' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">
              تنظیمات بخش Hero صفحه اصلی
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">عنوان بالای Hero (انگلیسی)</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.heroKicker}
                  onChange={(e) => setDraft({ ...draft, heroKicker: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">تیتر اصلی (انگلیسی)</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.heroTitle}
                  onChange={(e) => setDraft({ ...draft, heroTitle: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">عنوان Hero (فروشگاه فارسی)</span>
              <input
                type="text"
                value={draft.heroPersTitle}
                onChange={(e) => setDraft({ ...draft, heroPersTitle: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">توضیح Hero</span>
              <textarea
                rows={3}
                value={draft.heroPersDesc}
                onChange={(e) => setDraft({ ...draft, heroPersDesc: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">متن دکمه (CTA)</span>
                <input
                  type="text"
                  value={draft.heroPersCta}
                  onChange={(e) => setDraft({ ...draft, heroPersCta: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">لینک CTA</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.heroCtaLink}
                  onChange={(e) => setDraft({ ...draft, heroCtaLink: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                تصویر پس‌زمینه Hero (تمام صفحه 100vh)
              </span>
              <div className="flex items-center gap-gutter-md">
                <SafeImage
                  src={draft.heroImage}
                  alt="تصویر Hero"
                  fallbackLabel="HERO"
                  className="w-28 h-16 rounded-md object-cover border border-light-outline-variant"
                />
                <button
                  type="button"
                  onClick={() => cycleImage('heroImage')}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                >
                  تغییر تصویر Hero
                </button>
              </div>
            </div>
          </article>

          {/* Campaign 1 & 2 Quick Summary Cards */}
          <div className="flex flex-col gap-gutter-lg">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-light-on-surface">Campaign اول</h2>
                <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  فعال در صفحه اصلی
                </span>
              </header>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">عنوان کمپین</span>
                <input
                  type="text"
                  value={draft.campaign1Title}
                  onChange={(e) => setDraft({ ...draft, campaign1Title: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">متن کمپین</span>
                <input
                  type="text"
                  value={draft.campaign1Subtitle}
                  onChange={(e) => setDraft({ ...draft, campaign1Subtitle: e.target.value })}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
                />
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">محصول مرتبط</span>
                  <select
                    value={draft.campaign1Product}
                    onChange={(e) => setDraft({ ...draft, campaign1Product: e.target.value })}
                    className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">متن CTA</span>
                  <input
                    type="text"
                    value={draft.campaign1Cta}
                    onChange={(e) => setDraft({ ...draft, campaign1Cta: e.target.value })}
                    className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md focus:outline-none focus:border-light-primary"
                  />
                </label>
              </div>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-light-on-surface">Campaign دوم</h2>
                <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                  پیشنهاد ویژه
                </span>
              </header>
              <div className="flex items-center gap-gutter-md">
                <button
                  type="button"
                  onClick={() => cycleImage('campaign2Image')}
                  title="تغییر تصویر کمپین"
                  className="shrink-0 cursor-pointer"
                >
                  <SafeImage
                    src={draft.campaign2Image}
                    alt="تصویر کمپین دوم"
                    fallbackLabel="CAMP 2"
                    className="w-24 h-16 rounded-md object-cover border border-light-outline-variant"
                  />
                </button>
                <div className="flex-1 flex flex-col gap-gutter-xs">
                  <input
                    type="text"
                    value={draft.campaign2Title}
                    onChange={(e) => setDraft({ ...draft, campaign2Title: e.target.value })}
                    className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md focus:outline-none focus:border-light-primary"
                  />
                  <input
                    type="text"
                    value={draft.campaign2Subtitle}
                    onChange={(e) => setDraft({ ...draft, campaign2Subtitle: e.target.value })}
                    className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm focus:outline-none focus:border-light-primary"
                  />
                </div>
              </div>
            </article>
          </div>
        </section>
      )}

      {/* CAMPAIGN 1 TAB */}
      {activeTab === 'camp1' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md max-w-2xl">
          <h2 className="font-title text-title-lg text-light-on-surface">ویرایشگر کامل Campaign اول</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            عنوان، متن، محصول مرتبط و دکمه اقدام کمپین اول را در اینجا به‌روزرسانی کنید.
          </p>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">عنوان کمپین</span>
            <input
              type="text"
              value={draft.campaign1Title}
              onChange={(e) => setDraft({ ...draft, campaign1Title: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">متن توضیح</span>
            <textarea
              rows={2}
              value={draft.campaign1Subtitle}
              onChange={(e) => setDraft({ ...draft, campaign1Subtitle: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">محصول مرتبط</span>
              <select
                value={draft.campaign1Product}
                onChange={(e) => setDraft({ ...draft, campaign1Product: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">متن دکمه</span>
              <input
                type="text"
                value={draft.campaign1Cta}
                onChange={(e) => setDraft({ ...draft, campaign1Cta: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md"
              />
            </label>
          </div>
        </section>
      )}

      {/* CAMPAIGN 2 TAB */}
      {activeTab === 'camp2' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md max-w-2xl">
          <h2 className="font-title text-title-lg text-light-on-surface">ویرایشگر کامل Campaign دوم</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            تنظیمات بنر دوم صفحه اصلی و لینک سفارش اختصاصی.
          </p>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">عنوان کمپین دوم</span>
            <input
              type="text"
              value={draft.campaign2Title}
              onChange={(e) => setDraft({ ...draft, campaign2Title: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">زیرعنوان / دعوت به اقدام</span>
            <input
              type="text"
              value={draft.campaign2Subtitle}
              onChange={(e) => setDraft({ ...draft, campaign2Subtitle: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
          </label>
          <div className="flex items-center gap-gutter-md">
            <SafeImage
              src={draft.campaign2Image}
              alt="تصویر کمپین دوم"
              fallbackLabel="CAMP 2"
              className="w-32 h-20 rounded-md object-cover border border-light-outline-variant"
            />
            <button
              type="button"
              onClick={() => cycleImage('campaign2Image')}
              className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
            >
              تعویض تصویر بنر
            </button>
          </div>
        </section>
      )}

      {/* FEATURED TAB */}
      {activeTab === 'featured' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-light-on-surface">محصولات منتخب صفحه اصلی</h2>
          <label className="flex flex-col gap-gutter-xs max-w-xl">
            <span className="font-label text-label-md text-light-on-surface">تیتر بخش معرفی (انگلیسی)</span>
            <input
              type="text"
              dir="ltr"
              value={draft.featuredTitle}
              onChange={(e) => setDraft({ ...draft, featuredTitle: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            {products.map((p) => (
              <div
                key={p.id}
                className="border border-light-outline-variant rounded-md p-gutter-sm flex flex-col gap-gutter-sm bg-light-surface-container-low"
              >
                <SafeImage
                  src={p.mainImage}
                  alt={p.mainImageAlt}
                  fallbackLabel={p.sku}
                  className="w-full h-28 rounded-sm object-cover"
                />
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface truncate">
                    {p.name}
                  </span>
                  <input
                    type="checkbox"
                    checked={p.featured}
                    onChange={(e) => {
                      void handleToggleFeatured(p, e.target.checked);
                    }}
                    aria-label={`نمایش ${p.name} در صفحه اصلی`}
                    className="rounded-sm border-light-outline text-light-primary cursor-pointer"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ABOUT TAB */}
      {activeTab === 'about' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md max-w-2xl">
          <h2 className="font-title text-title-lg text-light-on-surface">متن صفحه درباره ما</h2>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">سرتیتر صفحه About (انگلیسی)</span>
            <input
              type="text"
              dir="ltr"
              value={draft.aboutHeadline}
              onChange={(e) => setDraft({ ...draft, aboutHeadline: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">بیوگرافی و معرفی استودیو</span>
            <textarea
              rows={4}
              dir="ltr"
              value={draft.aboutBio}
              onChange={(e) => setDraft({ ...draft, aboutBio: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
          </label>
        </section>
      )}

      {/* CONTACT TAB */}
      {activeTab === 'contact' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">اطلاعات تماس و پشتیبانی</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              تغییر این بخش اطلاعات تماس Footer و صفحه Contact را همزمان به‌روزرسانی می‌کند.
            </p>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">ایمیل رسمی</span>
              <input
                type="email"
                dir="ltr"
                value={draft.contactEmail}
                onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">متن دعوت به همکاری</span>
              <textarea
                rows={3}
                dir="ltr"
                value={draft.contactSubtitle}
                onChange={(e) => setDraft({ ...draft, contactSubtitle: e.target.value })}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface">
              پیام‌های دریافتی از فرم Contact
            </h2>
            {inquiries.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                هنوز پیام جدیدی از فرم تماس وب‌سایت ارسال نشده است.
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {inquiries.map((inq) => (
                  <li
                    key={inq.id}
                    className="p-gutter-sm rounded-md bg-light-surface-container-low flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-light-on-surface">{inq.name}</span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        {inq.projectType}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">{inq.email}</span>
                    <p className="font-body text-body-sm text-light-on-surface">{inq.brief}</p>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </section>
      )}

      {/* FAQ TAB */}
      {activeTab === 'faq' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">سوالات متداول (FAQ)</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                افزودن، ویرایش و مرتب‌سازی پرسش و پاسخ‌های مشتریان.
              </p>
            </div>
            <button
              type="button"
              onClick={addFaqItem}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                add
              </span>
              <span>افزودن پرسش</span>
            </button>
          </div>

          <div className="flex flex-col gap-gutter-md">
            {draft.faqItems.map((item, idx) => (
              <div
                key={idx}
                className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <input
                    type="text"
                    value={item.q}
                    onChange={(e) => {
                      const next = [...draft.faqItems];
                      next[idx] = { ...next[idx], q: e.target.value };
                      setDraft({ ...draft, faqItems: next });
                    }}
                    className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-lg"
                  />
                  <button
                    type="button"
                    onClick={() => removeFaqItem(idx)}
                    aria-label="حذف پرسش"
                    className="w-8 h-8 rounded-md text-light-error hover:bg-light-error-container/40 flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      delete
                    </span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={item.a}
                  onChange={(e) => {
                    const next = [...draft.faqItems];
                    next[idx] = { ...next[idx], a: e.target.value };
                    setDraft({ ...draft, faqItems: next });
                  }}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-body text-body-sm"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FOOTER TAB */}
      {activeTab === 'footer' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md max-w-2xl">
          <h2 className="font-title text-title-lg text-light-on-surface">محتوای Footer</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            متن کپی‌رایت، لینک‌های سریع و شبکه‌های اجتماعی ALIMODES.
          </p>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">متن کپی‌رایت</span>
            <input
              type="text"
              dir="ltr"
              value={draft.footerCopyright}
              onChange={(e) => setDraft({ ...draft, footerCopyright: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">شعار تخصصی Footer</span>
            <input
              type="text"
              dir="ltr"
              value={draft.footerTagline}
              onChange={(e) => setDraft({ ...draft, footerTagline: e.target.value })}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
            />
          </label>
        </section>
      )}
    </AdminLayout>
  );
};
