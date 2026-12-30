import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { productMediaApi } from '../../services/api';
import { ProductMedia, ProductMediaType } from '../../types';
import { toFriendlyPersianMessage } from '../../utils/apiErrors';

/** Per-type presentation config (labels, icons, accepted extensions, limits). */
interface MediaTypeConfig {
  type: ProductMediaType;
  title: string;
  hint: string;
  accept: string;
  extensions: string[];
  icon: string;
  /** Single-value types replace the existing file instead of appending. */
  single: boolean;
  maxMB: number;
}

const MEDIA_CONFIG: MediaTypeConfig[] = [
  {
    type: 'main_image',
    title: 'تصویر اصلی محصول',
    hint: 'تصویر شاخص که در کارت محصول و صفحه فروشگاه نمایش داده می‌شود.',
    accept: 'image/jpeg,image/jpg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
    icon: 'image',
    single: true,
    maxMB: 5,
  },
  {
    type: 'gallery_image',
    title: 'تصاویر پیش‌نمایش (گالری)',
    hint: 'چند تصویر اضافی برای نمایش در گالری صفحه محصول.',
    accept: 'image/jpeg,image/jpg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
    icon: 'photo_library',
    single: false,
    maxMB: 5,
  },
  {
    type: 'demo_video',
    title: 'ویدیو معرفی / دمو',
    hint: 'ویدیوی کوتاه معرفی محصول (MP4 یا WebM).',
    accept: 'video/mp4,video/webm',
    extensions: ['mp4', 'webm'],
    icon: 'movie',
    single: true,
    maxMB: 50,
  },
  {
    type: 'manual_pdf',
    title: 'راهنمای نصب و استفاده (PDF)',
    hint: 'فایل PDF راهنمای نصب و استفاده از محصول.',
    accept: 'application/pdf',
    extensions: ['pdf'],
    icon: 'picture_as_pdf',
    single: true,
    maxMB: 20,
  },
  {
    type: 'template_zip',
    title: 'فایل قالب قابل دانلود (ZIP)',
    hint: 'فایل ZIP قالب محصول برای دانلود خریداران.',
    accept: 'application/zip,.zip',
    extensions: ['zip'],
    icon: 'folder_zip',
    single: true,
    maxMB: 50,
  },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  const units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded.toLocaleString('fa-IR')} ${units[unit]}`;
}

function validateFileLocally(file: File, cfg: MediaTypeConfig): string | null {
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase() : '';
  if (!cfg.extensions.includes(ext)) {
    return `پسوند فایل مجاز نیست. پسوندهای مجاز: ${cfg.extensions.join('، ')}`;
  }
  if (file.size <= 0) return 'فایل انتخاب‌شده خالی است.';
  if (file.size > cfg.maxMB * 1024 * 1024) {
    return `حجم فایل نباید بیشتر از ${cfg.maxMB} مگابایت باشد.`;
  }
  return null;
}

/**
 * Media endpoints already return specific, user-facing Persian messages
 * (e.g. "تصویر اصلی برای این محصول قبلاً ثبت شده است..."). Prefer those over
 * the generic status-based text, and fall back to the shared mapper otherwise.
 */
function mediaErrorMessage(err: unknown): string {
  const serverMessage =
    err && typeof err === 'object' && 'message' in err ? String((err as Error).message || '') : '';
  if (/[\u0600-\u06FF]/.test(serverMessage)) return serverMessage;
  return toFriendlyPersianMessage(err);
}

interface ProductMediaManagerProps {
  /** Product the media belongs to. Empty for an unsaved new product. */
  productId: string;
  /**
   * Staged-file mode: when there is no product id yet, files are queued locally
   * so the parent can upload them right after the product is created.
   */
  staged?: boolean;
  /** Pending files (only used when staged is true). */
  pendingFiles?: Partial<Record<ProductMediaType, File[]>>;
  /** Adds/removes a staged file. */
  onStageFile?: (type: ProductMediaType, file: File | null, removeIndex?: number) => void;
  /** Called whenever the media list changes (for parent summary/preview). */
  onMediaChange?: (media: ProductMedia[]) => void;
  /** Optional id of an unsaved upload placeholder to show as "queued". */
  queuedTypes?: ProductMediaType[];
}

export const ProductMediaManager: React.FC<ProductMediaManagerProps> = ({
  productId,
  staged = false,
  pendingFiles,
  onStageFile,
  onMediaChange,
  queuedTypes = [],
}) => {
  const [media, setMedia] = useState<ProductMedia[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadingType, setUploadingType] = useState<ProductMediaType | null>(null);
  const [progress, setProgress] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetRef = useRef<ProductMedia | null>(null);
  const notifyChangeRef = useRef(onMediaChange);
  notifyChangeRef.current = onMediaChange;

  const grouped = useMemo(() => {
    const map: Record<ProductMediaType, ProductMedia[]> = {
      main_image: [],
      gallery_image: [],
      demo_video: [],
      manual_pdf: [],
      template_zip: [],
    };
    for (const item of media) map[item.mediaType].push(item);
    for (const key of Object.keys(map) as ProductMediaType[]) {
      map[key].sort((a, b) => a.displayOrder - b.displayOrder);
    }
    return map;
  }, [media]);

  useEffect(() => {
    notifyChangeRef.current?.(media);
  }, [media]);

  const loadMedia = useCallback(async () => {
    if (!productId || staged) {
      setMedia([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await productMediaApi.list(productId);
      setMedia(res.data ?? []);
    } catch (err) {
      setLoadError(mediaErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [productId, staged]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const handlePick = (cfg: MediaTypeConfig) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const localError = validateFileLocally(file, cfg);
    if (localError) {
      setActionError(localError);
      return;
    }
    setActionError(null);

    // Staged mode (new, unsaved product): queue the file for upload after create.
    if (staged || !productId) {
      const existingPending = pendingFiles?.[cfg.type] ?? [];
      if (cfg.single && existingPending.length > 0) {
        onStageFile?.(cfg.type, file, 0);
      } else {
        onStageFile?.(cfg.type, file);
      }
      return;
    }

    const target = grouped[cfg.type][0];
    if (cfg.single && target) {
      void doReplace(target, file, cfg);
      return;
    }
    void doUpload(cfg, file);
  };

  const doUpload = async (cfg: MediaTypeConfig, file: File) => {
    setUploadingType(cfg.type);
    setProgress(0);
    try {
      const res = await productMediaApi.upload(productId, cfg.type, file, {
        onProgress: setProgress,
      });
      setMedia((prev) => [...prev.filter((m) => m.id !== res.data.id), res.data]);
    } catch (err) {
      setActionError(mediaErrorMessage(err));
      // Re-sync with the server so the list is not left stale after a failure.
      void loadMedia();
    } finally {
      setUploadingType(null);
      setProgress(0);
    }
  };

  const doReplace = async (target: ProductMedia, file: File, cfg: MediaTypeConfig) => {
    setReplacingId(target.id);
    setUploadingType(cfg.type);
    setProgress(0);
    try {
      const res = await productMediaApi.replace(productId, target.id, file, {
        onProgress: setProgress,
      }, target.mediaType);
      if (res.data) {
        setMedia((prev) => prev.map((m) => (m.id === target.id ? res.data : m)));
      }
    } catch (err) {
      setActionError(mediaErrorMessage(err));
    } finally {
      setReplacingId(null);
      setUploadingType(null);
      setProgress(0);
    }
  };

  const handleRemove = async (item: ProductMedia) => {
    setBusyId(item.id);
    setActionError(null);
    try {
      await productMediaApi.remove(productId, item.id);
      setMedia((prev) => prev.filter((m) => m.id !== item.id));
    } catch (err) {
      setActionError(mediaErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceClick = (item: ProductMedia) => {
    replaceTargetRef.current = item;
    replaceInputRef.current?.click();
  };

  const handleReplaceInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = replaceTargetRef.current;
    replaceTargetRef.current = null;
    if (!file || !target) return;
    const cfg = MEDIA_CONFIG.find((c) => c.type === target.mediaType);
    if (!cfg) return;
    const localError = validateFileLocally(file, cfg);
    if (localError) {
      setActionError(localError);
      return;
    }
    setActionError(null);
    void doReplace(target, file, cfg);
  };

  const handleMoveGallery = async (item: ProductMedia, direction: -1 | 1) => {
    const list = [...grouped.gallery_image];
    const index = list.findIndex((m) => m.id === item.id);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= list.length) return;
    [list[index], list[swapIndex]] = [list[swapIndex], list[index]];
    setBusyId(item.id);
    setActionError(null);
    try {
      const res = await productMediaApi.reorder(
        productId,
        list.map((m) => m.id)
      );
      if (res.data) setMedia(res.data);
    } catch (err) {
      setActionError(mediaErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const renderProgress = (cfg: MediaTypeConfig) => {
    if (uploadingType !== cfg.type) return null;
    return (
      <div className="w-full flex flex-col gap-gutter-xs" role="status" aria-live="polite">
        <div className="flex items-center justify-between font-label text-label-sm text-light-on-surface-variant">
          <span>در حال بارگذاری…</span>
          <span className="font-mono tabular-nums">{progress}%</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
          <div className="h-full bg-light-primary transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-gutter-sm py-gutter-lg text-light-on-surface-variant font-label text-label-md">
        <span className="material-symbols-outlined animate-pulse" aria-hidden="true">
          hourglass_empty
        </span>
        در حال بارگذاری فایل‌های محصول…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center gap-gutter-md py-gutter-lg rounded-lg border border-light-error-container bg-light-error-container/40 text-light-on-error-container font-body text-center">
        <p className="font-label text-label-md">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadMedia()}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-error text-light-on-error font-label text-label-md cursor-pointer"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            refresh
          </span>
          تلاش دوباره
        </button>
      </div>
    );
  }

  const renderEmptyBox = (cfg: MediaTypeConfig) => (
    <label className="flex flex-col items-center justify-center gap-gutter-xs rounded-lg border border-dashed border-light-outline bg-light-surface-container-low min-h-[8.5rem] p-gutter-md text-light-on-surface-variant hover:border-light-primary cursor-pointer transition-colors">
      <span className="material-symbols-outlined text-[2rem]" aria-hidden="true">
        {cfg.icon}
      </span>
      <span className="font-label text-label-md text-light-on-surface">افزودن {cfg.title}</span>
      <span className="font-body text-body-sm text-center">
        {cfg.extensions.map((e) => `.${e}`).join('، ')} — حداکثر {cfg.maxMB} مگابایت
      </span>
      <input type="file" accept={cfg.accept} className="hidden" onChange={handlePick(cfg)} />
    </label>
  );

  const renderStagedNote = () => (
    <p className="font-body text-body-sm text-light-on-surface-variant">
      این فایل پس از ذخیره محصول به‌صورت خودکار بارگذاری می‌شود.
    </p>
  );

  /** Row of replace / remove buttons shared by every media card. */
  const renderActions = (item: ProductMedia, cfg: MediaTypeConfig) => {
    const busy = busyId === item.id || replacingId === item.id;
    return (
      <div className="flex flex-wrap items-center gap-gutter-xs">
        <button
          type="button"
          onClick={() => handleReplaceClick(item)}
          disabled={busy}
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            swap_horiz
          </span>
          جایگزینی
        </button>
        <button
          type="button"
          onClick={() => void handleRemove(item)}
          disabled={busy}
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md border border-light-error-container bg-light-error-container/30 text-light-error font-label text-label-sm hover:bg-light-error-container cursor-pointer disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            {busy ? 'hourglass_empty' : 'delete'}
          </span>
          حذف
        </button>
      </div>
    );
  };

  const renderFileMeta = (item: ProductMedia) => (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span
        className="font-label text-label-md text-light-on-surface truncate"
        title={item.originalFilename}
        dir="auto"
      >
        {item.originalFilename}
      </span>
      <span className="font-body text-body-sm text-light-on-surface-variant" dir="rtl">
        {formatBytes(item.sizeBytes)}
      </span>
    </div>
  );

  const renderImagePreview = (item: ProductMedia, alt: string) => (
    <div className="rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low aspect-[16/10] w-full max-w-[14rem]">
      {item.url ? (
        <img src={item.url} alt={alt} className="w-full h-full object-cover" loading="lazy" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-light-on-surface-variant">
          <span className="material-symbols-outlined" aria-hidden="true">
            image
          </span>
        </div>
      )}
    </div>
  );

  const mainCfg = MEDIA_CONFIG[0];
  const galleryCfg = MEDIA_CONFIG[1];
  const videoCfg = MEDIA_CONFIG[2];
  const pdfCfg = MEDIA_CONFIG[3];
  const zipCfg = MEDIA_CONFIG[4];

  const pendingMain = pendingFiles?.main_image?.[0] ?? null;
  const pendingGallery = pendingFiles?.gallery_image ?? [];
  const pendingVideo = pendingFiles?.demo_video?.[0] ?? null;
  const pendingPdf = pendingFiles?.manual_pdf?.[0] ?? null;
  const pendingZip = pendingFiles?.template_zip?.[0] ?? null;

  const mainItem = grouped.main_image[0] ?? null;
  const videoItem = grouped.demo_video[0] ?? null;
  const pdfItem = grouped.manual_pdf[0] ?? null;
  const zipItem = grouped.template_zip[0] ?? null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Hidden shared input used by every "replace" button */}
      <input ref={replaceInputRef} type="file" className="hidden" onChange={handleReplaceInput} />

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-gutter-sm rounded-md border border-light-error-container bg-light-error-container/40 px-gutter-md py-gutter-sm text-light-on-error-container font-body text-body-sm"
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            error
          </span>
          <span>{actionError}</span>
        </div>
      )}

      {/* 1) Main image */}
      <section className="flex flex-col gap-gutter-sm">
        <div className="flex items-start justify-between gap-gutter-sm">
          <div>
            <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-gutter-xs">
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                {mainCfg.icon}
              </span>
              {mainCfg.title}
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">{mainCfg.hint}</p>
          </div>
        </div>

        {mainItem ? (
          <div className="flex flex-col sm:flex-row gap-gutter-md rounded-lg border border-light-outline-variant p-gutter-md">
            {renderImagePreview(mainItem, mainItem.originalFilename)}
            <div className="flex flex-col justify-between gap-gutter-sm flex-1 min-w-0">
              {renderFileMeta(mainItem)}
              {renderProgress(mainCfg)}
              {renderActions(mainItem, mainCfg)}
            </div>
          </div>
        ) : pendingMain ? (
          <div className="flex items-center justify-between gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-primary" aria-hidden="true">
                image
              </span>
              <div className="min-w-0">
                <span className="font-label text-label-md truncate block" dir="auto">
                  {pendingMain.name}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {formatBytes(pendingMain.size)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStageFile?.(mainCfg.type, null, 0)}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant font-label text-label-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                close
              </span>
              حذف
            </button>
          </div>
        ) : (
          renderEmptyBox(mainCfg)
        )}
        {(staged || !productId) && pendingMain && renderStagedNote()}
      </section>

      {/* 2) Gallery images */}
      <section className="flex flex-col gap-gutter-sm">
        <div>
          <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              {galleryCfg.icon}
            </span>
            {galleryCfg.title}
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">{galleryCfg.hint}</p>
        </div>

        {grouped.gallery_image.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            {grouped.gallery_image.map((item, index) => (
              <div
                key={item.id}
                className="flex gap-gutter-sm rounded-lg border border-light-outline-variant p-gutter-sm"
              >
                {renderImagePreview(item, item.altText || item.originalFilename)}
                <div className="flex flex-col justify-between gap-gutter-xs flex-1 min-w-0">
                  {renderFileMeta(item)}
                  {renderActions(item, galleryCfg)}
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => void handleMoveGallery(item, -1)}
                      disabled={index === 0 || busyId === item.id}
                      aria-label="انتقال به قبل"
                      className="inline-flex items-center px-gutter-xs py-gutter-xs rounded-md border border-light-outline-variant cursor-pointer disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveGallery(item, 1)}
                      disabled={index === grouped.gallery_image.length - 1 || busyId === item.id}
                      aria-label="انتقال به بعد"
                      className="inline-flex items-center px-gutter-xs py-gutter-xs rounded-md border border-light-outline-variant cursor-pointer disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        arrow_back
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {renderProgress(galleryCfg)}
        {renderEmptyBox(galleryCfg)}
        {pendingGallery.length > 0 && (
          <div className="flex flex-col gap-gutter-xs">
            {pendingGallery.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="flex items-center justify-between gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs"
              >
                <span className="font-label text-label-sm truncate" dir="auto">
                  {file.name}
                </span>
                <button
                  type="button"
                  onClick={() => onStageFile?.(galleryCfg.type, null, index)}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-error cursor-pointer"
                >
                  حذف
                </button>
              </div>
            ))}
            {renderStagedNote()}
          </div>
        )}
      </section>


      {/* 3) Demo video */}
      <section className="flex flex-col gap-gutter-sm">
        <div>
          <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              {videoCfg.icon}
            </span>
            {videoCfg.title}
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">{videoCfg.hint}</p>
        </div>

        {videoItem ? (
          <div className="flex flex-col gap-gutter-sm rounded-lg border border-light-outline-variant p-gutter-md">
            {videoItem.url && (
              <video
                src={videoItem.url}
                controls
                preload="metadata"
                className="w-full max-w-[28rem] rounded-md bg-black aspect-video"
              />
            )}
            <div className="flex flex-col gap-gutter-sm">
              {renderFileMeta(videoItem)}
              {renderProgress(videoCfg)}
              {renderActions(videoItem, videoCfg)}
            </div>
          </div>
        ) : pendingVideo ? (
          <div className="flex items-center justify-between gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-primary" aria-hidden="true">
                movie
              </span>
              <div className="min-w-0">
                <span className="font-label text-label-md truncate block" dir="auto">
                  {pendingVideo.name}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {formatBytes(pendingVideo.size)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStageFile?.(videoCfg.type, null, 0)}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant font-label text-label-sm cursor-pointer"
            >
              حذف
            </button>
          </div>
        ) : (
          renderEmptyBox(videoCfg)
        )}
        {(staged || !productId) && pendingVideo && renderStagedNote()}
      </section>

      {/* 4) PDF manual */}
      <section className="flex flex-col gap-gutter-sm">
        <div>
          <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              {pdfCfg.icon}
            </span>
            {pdfCfg.title}
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">{pdfCfg.hint}</p>
        </div>

        {pdfItem ? (
          <div className="flex flex-col gap-gutter-sm rounded-lg border border-light-outline-variant p-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-error" aria-hidden="true">
                picture_as_pdf
              </span>
              {renderFileMeta(pdfItem)}
            </div>
            <a
              href={pdfItem.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-primary underline cursor-pointer w-fit"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                visibility
              </span>
              مشاهده / دانلود فایل
            </a>
            {renderProgress(pdfCfg)}
            {renderActions(pdfItem, pdfCfg)}
          </div>
        ) : pendingPdf ? (
          <div className="flex items-center justify-between gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-primary" aria-hidden="true">
                picture_as_pdf
              </span>
              {renderFileMeta({
                originalFilename: pendingPdf.name,
                sizeBytes: pendingPdf.size,
              } as ProductMedia)}
            </div>
            <button
              type="button"
              onClick={() => onStageFile?.(pdfCfg.type, null, 0)}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant font-label text-label-sm cursor-pointer"
            >
              حذف
            </button>
          </div>
        ) : (
          renderEmptyBox(pdfCfg)
        )}
        {(staged || !productId) && pendingPdf && renderStagedNote()}
      </section>


      {/* 5) Template ZIP */}
      <section className="flex flex-col gap-gutter-sm">
        <div>
          <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              {zipCfg.icon}
            </span>
            {zipCfg.title}
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">{zipCfg.hint}</p>
        </div>

        {zipItem ? (
          <div className="flex flex-col gap-gutter-sm rounded-lg border border-light-outline-variant p-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-primary" aria-hidden="true">
                folder_zip
              </span>
              {renderFileMeta(zipItem)}
            </div>
            <a
              href={zipItem.downloadUrl}
              className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-primary underline cursor-pointer w-fit"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                download
              </span>
              دانلود فایل ZIP
            </a>
            {renderProgress(zipCfg)}
            {renderActions(zipItem, zipCfg)}
          </div>
        ) : pendingZip ? (
          <div className="flex items-center justify-between gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-primary" aria-hidden="true">
                folder_zip
              </span>
              {renderFileMeta({
                originalFilename: pendingZip.name,
                sizeBytes: pendingZip.size,
              } as ProductMedia)}
            </div>
            <button
              type="button"
              onClick={() => onStageFile?.(zipCfg.type, null, 0)}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant font-label text-label-sm cursor-pointer"
            >
              حذف
            </button>
          </div>
        ) : (
          renderEmptyBox(zipCfg)
        )}
        {(staged || !productId) && pendingZip && renderStagedNote()}
      </section>
    </div>
  );
};

export default ProductMediaManager;

