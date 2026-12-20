import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export type CsrfVerification =
  | { valid: true }
  | { valid: false; message: string };

/**
 * Validates the double-submit CSRF pair: the readable csrfToken cookie and the
 * X-CSRF-Token header must both exist and match.
 */
export function verifyCsrfTokens(req: Request): CsrfVerification {
  const csrfTokenFromCookie = req.cookies?.csrfToken;
  const headerValue = req.headers['x-csrf-token'];
  const csrfTokenFromHeader = Array.isArray(headerValue) ? headerValue[0] : headerValue;

  if (!csrfTokenFromCookie) {
    return { valid: false, message: 'CSRF token missing from cookie' };
  }
  if (!csrfTokenFromHeader) {
    return { valid: false, message: 'CSRF token missing from header' };
  }
  if (
    typeof csrfTokenFromCookie !== 'string' ||
    typeof csrfTokenFromHeader !== 'string'
  ) {
    return { valid: false, message: 'Invalid CSRF token' };
  }

  const cookieBuffer = Buffer.from(csrfTokenFromCookie);
  const headerBuffer = Buffer.from(csrfTokenFromHeader);
  if (
    cookieBuffer.length !== headerBuffer.length ||
    !crypto.timingSafeEqual(cookieBuffer, headerBuffer)
  ) {
    return { valid: false, message: 'Invalid CSRF token' };
  }

  return { valid: true };
}

/**
 * Conditional CSRF protection for protected mutation routes.
 *
 * Browser sessions use the HttpOnly sessionToken cookie and are therefore
 * vulnerable to CSRF; they must provide a matching csrfToken cookie and
 * X-CSRF-Token header. Requests authenticated only with a Bearer token (no
 * sessionToken cookie) are not cookie-authenticated and are allowed through
 * so API clients and public endpoints keep working.
 */
export const csrfProtection = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }
  if (!req.cookies?.sessionToken) {
    next();
    return;
  }

  const result = verifyCsrfTokens(req);
  if (!result.valid) {
    res.status(403).json({
      error: { code: 'CSRF_ERROR', message: result.message },
    });
    return;
  }
  next();
};
