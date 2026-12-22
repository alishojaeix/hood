import React, { useEffect, useRef, useState } from 'react';

interface SilentVideoPreviewProps {
  src?: string;
  poster?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

/**
 * Decorative, silent project/template preview.
 * Videos have no audio stream at the file level, so the player exposes no audio UI.
 * Loading is deferred until the card scrolls into view, and metadata only is fetched.
 */
export const SilentVideoPreview: React.FC<SilentVideoPreviewProps> = ({
  src,
  poster,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) return;
    const node = containerRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-neutral-800 via-neutral-900 to-black text-neutral-300 select-none ${className}`}
      >
        <span className="font-mono text-xs tracking-widest uppercase opacity-75 px-3 text-center">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative w-full h-full bg-dark-surface-container-lowest ${className}`}>
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      {visible && (
        <video
          src={src}
          poster={poster}
          muted
          loop
          autoPlay
          playsInline
          preload="metadata"
          disablePictureInPicture
          disableRemotePlayback
          controls={false}
          tabIndex={-1}
          aria-label={alt}
          onError={() => setFailed(true)}
          className="relative w-full h-full object-cover"
        />
      )}
    </div>
  );
};
