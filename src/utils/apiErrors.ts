/**
 * Persian-friendly API error mapping.
 * Maps common backend error categories to human-readable Persian messages
 * without leaking raw 5xx internals, stack traces, or connection details.
 */

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export function isApiError(value: unknown): value is ApiError {
  return (
    value != null &&
    typeof value === 'object' &&
    'message' in value
  );
}

export function extractApiError(err: unknown): { status?: number; code?: string; message: string } {
  if (!isApiError(err)) {
    return { status: undefined, code: undefined, message: 'خطای ناشناس رخ داد.' };
  }
  return {
    status: err.status,
    code: err.code,
    message: err.message || 'خطای سرور رخ داد.',
  };
}

/**
 * Friendly Persian messages for common error categories.
 * Never includes raw server internals, stack traces, connection strings,
 * credentials, or database details.
 */
export function toFriendlyPersianMessage(err: unknown): string {
  const { status, code, message } = extractApiError(err);

  // Network / connection failures
  if (!status && !code) {
    return 'ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید و دوباره تلاش نمایید.';
  }

  switch (status) {
    case 400:
      // Structured validation errors carry a user-safe message; show it,
      // otherwise keep the generic banner so raw internals never leak.
      if (code === 'VALIDATION_ERROR' && message) return message;
      return 'اطلاعات ارسالی نامعتبر است. لطفاً مقادیر را بررسی کنید.';
    case 401:
      return 'احراز هویت ناموفق است. نام کاربری یا رمز عبور اشتباه است.';
    case 403:
      return 'دسترسی به این بخش برای شما مجاز نیست.';
    case 404:
      return 'درخواستی یافت نشد.';
    case 409:
      if (code === 'PRODUCT_ALREADY_PURCHASED') {
        return 'شما قبلاً این محصول را خریداری کرده‌اید و نمی‌توانید دوباره خریداری کنید.';
      }
      return 'موردی با این مشخصات قبلاً وجود دارد.';
    case 422:
      return message || 'خطا در اعتبارسنجی اطلاعات. لطفاً فرم را بررسی کنید.';
    case 429:
      return 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید و دوباره تلاش کنید.';
    case 500:
      return 'خطای داخلی سرور رخ داد. لطفاً چند لحظه بعد دوباره تلاش نمایید.';
    case 502:
    case 503:
      return 'سرور در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.';
    default:
      if (message) {
        // Truncate long internal messages to avoid leaking implementation details.
        return message.length > 120 ? message.slice(0, 120) + '…' : message;
      }
      return 'خطایی در پردازش درخواست رخ داد.';
  }
}

export function toPersianStatusLabel(status?: number): string {
  switch (status) {
    case 401:
      return 'تایید هویت لازم است';
    case 403:
      return 'دسترسی مجاز نیست';
    case 404:
      return 'یافت نشد';
    case 429:
      return 'محدودیت درخواست';
    case 500:
      return 'خطای سرور';
    case 502:
    case 503:
      return 'سرور در دسترس نیست';
    default:
      return 'خطا';
  }
}
