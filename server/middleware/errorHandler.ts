import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
  details?: unknown;
}

export const errorHandler = (
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_SERVER_ERROR';
  const message = err.message || 'Internal server error';

  // eslint-disable-next-line no-console
  console.error(`[${code}] ${message}`, err.stack);

  res.status(statusCode).json({
    error: {
      code,
      message,
      ...(process.env.NODE_ENV === 'development' && err.details
        ? { details: err.details }
        : {}),
      ...(process.env.NODE_ENV === 'development' && err.stack
        ? { stack: err.stack }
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
