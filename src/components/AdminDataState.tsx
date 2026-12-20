/**
 * Shared admin data-state UI component.
 * Provides consistent loading, empty, error, and inline status banner states
 * across all admin data tables. Uses Persian language and RTL-ready layout.
 */

import React, { ReactNode } from 'react';

interface AdminDataStateProps {
  /** Current loading state */
  loading?: boolean;
  /** Current error message (if any) */
  error: string | null;
  /** Items currently rendered */
  items: unknown[];
  /** Custom content to render when there is data */
  children?: ReactNode;
  /** Optional retry handler */
  onRetry?: () => void;
  /** Label for the empty state */
  emptyLabel?: string;
  /** Section title for inline status banner */
  sectionTitle?: string;
}

export function AdminDataState({
  loading = false,
  error,
  items,
  children,
  onRetry,
  emptyLabel = 'موردی یافت نشد.',
  sectionTitle,
}: AdminDataStateProps): ReactNode {
  const hasError = !!error;
  const hasItems = Array.isArray(items) && items.length > 0;

  if (loading && !hasItems) {
    return (
      <div className="flex flex-col items-center justify-center py-gutter-xl gap-gutter-sm text-light-on-surface-variant font-body">
        <span className="material-symbols-outlined text-title-lg animate-pulse" aria-hidden="true">
          hourglass_empty
        </span>
        <span className="font-label text-label-md">در حال بارگذاری…</span>
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="flex flex-col items-center justify-center py-gutter-xl gap-gutter-md rounded-lg border border-light-error-container bg-light-error-container/50 p-gutter-lg text-light-on-error-container text-center font-body">
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          error
        </span>
        <p className="font-label text-label-md max-w-md">
          {hasError ? error : 'خطایی در بارگذاری داده‌ها رخ داد.'}
        </p>
        {onRetry && (
          <button
            type="button"
            className="mt-gutter-sm inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-light-error text-light-on-error font-label text-label-lg hover:bg-light-error-container transition-colors cursor-pointer"
            onClick={onRetry}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              refresh
            </span>
            <span>تلاش دوباره</span>
          </button>
        )}
      </div>
    );
  }

  if (!hasItems) {
    return (
      <div className="flex flex-col items-center justify-center py-gutter-xl gap-gutter-sm rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-low p-gutter-lg text-light-on-surface-variant text-center font-body">
        <span className="material-symbols-outlined text-title-lg opacity-50" aria-hidden="true">
          remove
        </span>
        <p className="font-label text-label-md">{emptyLabel}</p>
      </div>
    );
  }

  return <>{children}</>;
}

interface StatusBannerProps {
  title?: string;
  status: 'loaded' | 'loading' | 'error' | 'empty';
  error?: string | null;
  itemCount?: number;
  onRetry?: () => void;
}

export function AdminStatusBanner({
  title,
  status,
  error,
  itemCount = 0,
  onRetry,
}: StatusBannerProps): ReactNode {
  const labelMap: Record<string, string> = {
    loaded: 'بارگذاری شد',
    loading: 'در حال بارگذاری…',
    error: 'خطا در بارگذاری',
    empty: 'خالی',
  };

  const variantMap: Record<string, string> = {
    loaded: 'bg-success-container text-on-success-container',
    loading: 'bg-info-container text-on-info-container',
    error: 'bg-light-error-container text-light-on-error-container',
    empty: 'bg-light-surface-container text-light-on-surface-variant',
  };

  const iconMap: Record<string, string> = {
    loaded: 'done_all',
    loading: 'hourglass_empty',
    error: 'error',
    empty: 'remove',
  };

  const statusLabel = labelMap[status] || 'نامشخص';
  const variantClass = variantMap[status] || 'bg-light-surface-container text-light-on-surface-variant';
  const iconName = iconMap[status] || 'help';

  const countText = itemCount > 0 ? `(${toPersianDigits(itemCount)} مورد)` : '';

  return (
    <div
      className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md font-label text-label-md ${variantClass}`}
    >
      <div className="flex items-center gap-gutter-xs">
        <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
          {iconName}
        </span>
        <span>{title ? `${title}: ` : ''}{statusLabel}</span>
        {countText && <span className="ml-gutter-sm font-mono text-mono-sm">{countText}</span>}
      </div>
      {status === 'error' && error && onRetry && (
        <button
          type="button"
          className="text-sm underline underline-offset-2 hover:text-light-on-error-container"
          onClick={onRetry}
        >
          تلاش دوباره
        </button>
      )}
    </div>
  );
}

// Small helper for Persian digits in banner counts
function toPersianDigits(value: number): string {
  return value.toString().replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[parseInt(d, 10)]);
}
