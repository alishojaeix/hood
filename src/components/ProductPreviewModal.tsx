import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Product, ProductMedia } from '../types';
import { SafeImage } from './SafeImage';
import { SilentVideoPreview } from './SilentVideoPreview';
import { resolveTelegramUrl } from '../utils/telegram';
import { formatToman } from '../utils/formatters';

export interface ProductPreviewModalProps {
  product: Product | null;
  onClose: () => void;
  onBuyTemplate?: () => void;
}

export const ProductPreviewModal: React.FC<ProductPreviewModalProps> = ({
  product,
  onClose,
  onBuyTemplate,
}) => {
  if (!product) return null;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [galleryHovered, setGalleryHovered] = useState<string | null>(null);

  const media = Array.isArray(product.media) ? product.media : [];
  const galleryImages = media.filter(
    (m: ProductMedia) => m.mediaType === 'gallery_image' && m.url
  );

  const livePreviewUrl =
    product.livePreviewUrl || product.demoVideo || product.video || '';
  const hasLivePreview = /^https?:\/\//i.test(livePreviewUrl);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const openExternalUrl = useCallback((url: string) => {
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      window.location.assign(url);
    }
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`پیش‌نمایش ${product.name}`}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-gutter-md"
      onClick={onClose}
    >
      <div
        dir="rtl"
        className="w-full max-w-4xl rounded-lg border border-dark-outline-variant bg-dark-surface-container-low overflow-hidden flex flex-col max-h-[90vh] flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-gutter-md p-gutter-lg border-b border-dark-outline-variant/40 bg-dark-surface-container-lowest">
          <div>
            <span className="font-label text-label-md font-bold text-dark-on-surface-variant">
              کد قالب: {product.model} · دسته‌بندی: {product.category}
            </span>
            <h2 className="font-headline text-headline-md font-black text-dark-on-surface mt-1">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره پیش‌نمایش"
            className="w-9 h-9 rounded-md border border-dark-outline-variant text-dark-on-surface hover:bg-dark-surface-container flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row gap-gutter-md overflow-y-auto p-gutter-lg">
          <div className="lg:w-1/2 flex flex-col gap-gutter-md">
            {product.demoVideo || product.video || product.mainImage ? (
              <div
                className="w-full aspect-[16/9] rounded-md overflow-hidden bg-dark-surface-container-lowest border border-dark-outline-variant relative"
              >
                <SilentVideoPreview
                  src={product.demoVideo ?? product.video ?? undefined}
                  poster={product.mainImage ?? undefined}
                  alt={product.mainImageAlt || product.name}
                  fallbackLabel={product.model}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <SafeImage
                src={product.mainImage}
                alt={product.mainImageAlt || product.name}
                fallbackLabel={product.model}
                className="w-full aspect-[16/9] rounded-md object-cover bg-dark-surface-container-lowest border border-dark-outline-variant"
              />
            )}
            {galleryImages.length > 0 && (
              <div className="grid grid-cols-3 gap-gutter-sm">
                {galleryImages.map((item: ProductMedia) => {
                  const selected = galleryHovered === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={item.altText || item.originalFilename}
                      onMouseEnter={() => setGalleryHovered(item.id)}
                      onMouseLeave={() => setGalleryHovered(null)}
                      onClick={() => {
                        const node = containerRef.current;
                        if (node) {
                          const main = node.querySelector('[data-preview-main]');
                          const img = main?.querySelector('img');
                          const video = main?.querySelector('video');
                          if (img) img.src = item.url;
                          if (video) video.poster = item.url;
                        }
                      }}
                      className={`rounded-md overflow-hidden border border-dark-outline-variant bg-dark-surface-container-lowest aspect-[4/3] cursor-pointer transition-colors ${selected ? 'border-dark-primary' : ''}`}
                    >
                      <SafeImage
                        src={item.url}
                        alt={item.altText || item.originalFilename}
                        fallbackLabel={item.originalFilename}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:w-1/2 flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40">
              <div className="flex flex-col">
                {product.discountPrice && (
                  <span className="font-body text-body-sm line-through text-dark-on-surface-variant tabular-nums">
                    {formatToman(product.price, true)}
                  </span>
                )}
                <span className="font-headline text-headline-md font-black text-dark-on-surface tabular-nums">
                  {formatToman(product.discountPrice ?? product.price, true)}
                </span>
              </div>
            </div>

            <div className="border border-dark-outline-variant/40 rounded-lg p-gutter-md bg-dark-surface-container-lowest">
              <p className="font-body text-body-sm font-bold text-dark-on-surface-variant mb-gutter-sm whitespace-pre-line">
                {product.shortDescription}
              </p>
              {product.fullDescription && (
                <div className="whitespace-pre-wrap">
                  <p className="font-body text-body-md text-dark-on-surface-variant">
                    {product.fullDescription}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/40">
              {hasLivePreview ? (
                <button
                  type="button"
                  onClick={() => openExternalUrl(livePreviewUrl)}
                  className="px-gutter-lg py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-black hover:bg-dark-primary cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span>View Live Preview</span>
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      open_in_new
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="px-gutter-lg py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest/50 font-label text-label-md font-black cursor-not-allowed"
                >
                  View Live Preview
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBuyTemplate?.();
                }}
                className="px-gutter-lg py-2 rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-md font-black hover:bg-dark-primary cursor-pointer"
              >
                Buy Template
              </button>
              <a
                href={resolveTelegramUrl(product.telegramLink)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-gutter-lg py-2 rounded-full border border-dark-outline-variant font-label text-label-md font-bold text-dark-on-surface hover:border-dark-on-surface cursor-pointer"
              >
                Ask on Telegram
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
