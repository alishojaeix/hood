import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
  details?: unknown;
}

/**
 * Safe error messages for production that do not leak raw internals,
 * stack traces, credentials, or database details.
 */
const PRODUCTION_SAFE_MESSAGES: Record<number, string> = {
  400: 'درخواست نامعتبر است.',
  401: 'احراز هویت ناموفق است.',
  403: 'دسترسی به این بخش مجاز نیست.',
  404: 'منبع درخواستی یافت نشد.',
  409: 'موردی با این مشخصات قبلاً وجود دارد.',
  422: 'خطا در اعتبارسنجی اطلاعات.',
  429: 'تعداد درخواست‌ها بیش از حد مجاز است.',
  500: 'خطای داخلی سرور رخ داد.',
  502: 'سرور در دسترس نیست.',
  503: 'سرور در دسترس نیست.',
};

function safeErrorMessage(err: AppError, statusCode: number): string {
  // In development, expose the real message for debugging.
  if (process.env.NODE_ENV !== 'production') {
    return err.message || 'Internal server error';
  }
  // In production, never leak raw err.message or stack for 5xx.
  return PRODUCTION_SAFE_MESSAGES[statusCode] || 'خطای داخلی سرور رخ داد.';
}

export const errorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const statusCode = err.statusCode || 500;
  const code = process.env.NODE_ENV === 'production' && statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : (err.code || 'INTERNAL_SERVER_ERROR');
  const message = safeErrorMessage(err, statusCode);
  const requestId = (req as any).id ?? 'unknown';

  // Log safe error details without stack traces or sensitive data.
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({
    requestId,
    timestamp: new Date().toISOString(),
    code,
    message,
    statusCode,
  }));

  res.status(statusCode).json({
    error: {
      code,
      message,
      requestId,
      ...(process.env.NODE_ENV === 'development' && err.details
        ? { details: err.details }
        : {}),
    },
  });
};

export const notFoundHandler = (
  _req: Request,
  res: Response
): void => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
};
