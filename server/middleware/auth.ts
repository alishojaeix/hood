import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { UserRole } from '../types/index.js';
import { query } from '../utils/db.js';

interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: UserRole;
    sessionVersion?: number;
  };
}

export type { AuthRequest };

interface TokenPayload {
  id: string;
  email?: string;
  role?: UserRole;
  sessionVersion?: number;
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.sessionToken;
  if (cookieToken) return cookieToken;
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim() || null;
  }
  return null;
}

function cookieClearOptions() {
  return {
    httpOnly: true,
    secure: Boolean((config as any).isProduction ?? process.env.NODE_ENV === 'production'),
    sameSite: 'strict' as const,
    path: '/',
  };
}

function verifyToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.sessionSecret);
    if (typeof decoded !== 'object' || decoded === null) return null;
    const payload = decoded as TokenPayload;
    if (typeof payload.id !== 'string' || !payload.id) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Resolves the current DB user state for a token. Returns null when the
 * account is missing/inactive, the session version was rotated, or the token
 * does not carry the current session version. The role is always taken from
 * the database so revoked/demoted accounts lose access immediately.
 */
async function resolveActiveSession(payload: TokenPayload): Promise<{
  id: string;
  email: string;
  role: UserRole;
  sessionVersion: number;
} | null> {
  let result;
  try {
    result = await query(
      'SELECT email, role, session_version FROM users WHERE id = $1 AND is_active = true',
      [payload.id]
    );
  } catch {
    // Database error (e.g. invalid UUID syntax) — treat as no active session
    // so authenticate returns 401 instead of surfacing a 500.
    return null;
  }
  const row = result.rows[0];
  if (!row) return null;

  const currentVersion = Number(row.session_version ?? 0);
  if (
    typeof payload.sessionVersion !== 'number' ||
    payload.sessionVersion !== currentVersion
  ) {
    return null;
  }

  if (row.role !== 'super_admin' && row.role !== 'customer') return null;

  return {
    id: payload.id,
    email: typeof row.email === 'string' ? row.email : payload.email ?? '',
    role: row.role as UserRole,
    sessionVersion: currentVersion,
  };
}

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractToken(req);

  if (!token) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    res.clearCookie('sessionToken', cookieClearOptions());
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session' },
    });
    return;
  }

  try {
    const sessionUser = await resolveActiveSession(decoded);
    if (!sessionUser) {
      res.clearCookie('sessionToken', cookieClearOptions());
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Session has been invalidated' },
      });
      return;
    }

    req.user = sessionUser;
    next();
  } catch (error) {
    next(error);
  }
};

export const authorize = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Insufficient permissions' },
      });
      return;
    }
    next();
  };
};

/**
 * Optionally populates req.user for public routes. Invalid, expired, revoked,
 * inactive, or stale-version tokens are ignored (treated as anonymous).
 */
export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractToken(req);
  if (token) {
    const decoded = verifyToken(token);
    if (decoded) {
      try {
        const sessionUser = await resolveActiveSession(decoded);
        if (sessionUser) {
          req.user = sessionUser;
        }
      } catch {
        // Ignore lookup failures for optional auth; treat as anonymous.
      }
    }
  }
  next();
};
