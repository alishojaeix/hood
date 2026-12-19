import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserRole } from '../types';
import { query } from '../utils/db';

interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: UserRole;
    sessionVersion?: number;
  };
}

export type { AuthRequest };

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

  try {
    const decoded = jwt.verify(token, config.sessionSecret) as {
      id: string;
      email: string;
      role: UserRole;
      sessionVersion?: number;
    };

    // Enforce session versioning so logout/login invalidates previous JWTs.
    if (decoded.sessionVersion !== undefined) {
      const result = await query('SELECT session_version FROM users WHERE id = $1 AND is_active = true', [decoded.id]);
      if (result.rows.length === 0) {
        res.clearCookie('sessionToken', cookieClearOptions());
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session' } });
        return;
      }
      const currentVersion = Number(result.rows[0].session_version ?? 0);
      if (Number(decoded.sessionVersion) !== currentVersion) {
        res.clearCookie('sessionToken', cookieClearOptions());
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Session has been invalidated' } });
        return;
      }
    }

    req.user = decoded;
    next();
  } catch {
    res.clearCookie('sessionToken', cookieClearOptions());
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session' },
    });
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

export const optionalAuth = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): void => {
  const token = extractToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, config.sessionSecret) as {
        id: string;
        email: string;
        role: UserRole;
      };
      req.user = decoded;
    } catch {
      // Ignore invalid tokens for optional auth
    }
  }
  next();
};
