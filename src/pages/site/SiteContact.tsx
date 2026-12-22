import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { resolveTelegramHandle, resolveTelegramUrl } from '../../utils/telegram';

export const SiteContact: React.FC = () => {
  const { cms, paymentSettings, storeSettings, addInquiry, notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectType, setProjectType] = useState('طراحی وب سه‌بعدی / WebGL');
  const [brief, setBrief] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim() || !email.trim()) {
      notify('لطفاً نام و ایمیل یا شماره تماس خود را وارد کنید.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await addInquiry({
        name: name.trim(),
        email: email.trim(),
        projectType,
        brief: brief.trim(),
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setBrief('');
      // addInquiry reports success via notify.
    } catch {
      // addInquiry already reports the failure via notify.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 px-gutter-lg py-section max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
      <section className="lg:col-span-5 flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
            شروع همکاری جدید
          </span>
          <h1 className="font-display text-display-lg font-black text-dark-on-surface">
            تماس با استودیو آلیمُدز
          </h1>
          <p className="font-body text-body-md text-dark-on-surface-variant">
            {cms.contactSubtitle}
          </p>
        </div>

        <div className="flex flex-col gap-gutter-md border-t border-dark-outline-variant/40 pt-gutter-lg">
          <div>
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant block">
              ایمیل رسمی
            </span>
            <a
              href={`mailto:${cms.contactEmail}`}
              dir="ltr"
              className="font-mono text-body-lg text-dark-on-surface hover:underline inline-block"
            >
              {cms.contactEmail}
            </a>
          </div>
          <div>
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant block">
              تلگرام پشتیبانی و سفارش
            </span>
            <a
              href={resolveTelegramUrl(storeSettings.telegramLink)}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="font-mono text-body-lg text-dark-on-surface hover:underline inline-block"
            >
              {resolveTelegramHandle(paymentSettings.telegramSupport)}
            </a>
          </div>
        </div>
      </section>

      <section className="lg:col-span-7 border border-dark-outline-variant/40 rounded-lg p-gutter-xl bg-dark-surface-container-low">
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                نام و نام خانوادگی
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="نام شما..."
                className="rounded-md border border-dark-outline-variant bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:outline-none focus:border-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
                ایمیل
              </span>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="rounded-md border border-dark-outline-variant bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-body-md text-dark-on-surface focus:outline-none focus:border-dark-on-surface"
              />
            </label>
          </div>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
              نوع پروژه
            </span>
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
              className="rounded-md border border-dark-outline-variant bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:outline-none focus:border-dark-on-surface"
            >
              <option>طراحی وب سه‌بعدی / WebGL</option>
              <option>سفارشی‌سازی قالب آماده</option>
              <option>طراحی فروشگاه اینترنتی اختصاصی</option>
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
              توضیحات پروژه
            </span>
            <textarea
              rows={4}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="درباره اهداف، زمان‌بندی و نیازمندی‌های پروژه خود بنویسید..."
              className="rounded-md border border-dark-outline-variant bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:outline-none focus:border-dark-on-surface"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="self-start inline-flex items-center gap-1.5 px-gutter-xl py-gutter-sm rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-lg font-black hover:bg-dark-primary transition-colors cursor-pointer disabled:opacity-50"
          >
            <span>ارسال درخواست همکاری</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              send
            </span>
          </button>

          {submitted && (
            <div role="status" className="p-gutter-md rounded-md bg-success-container text-on-success-container font-body text-body-sm font-bold">
              سپاسگزاریم — پیام و مشخصات پروژه شما در سیستم ثبت شد و در پنل مدیریت قابل مشاهده است.
            </div>
          )}
        </form>
      </section>
    </div>
  );
};
