import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { authService } from '../services/authService.js';
import { config } from '../config/index.js';
import { auditService } from '../services/auditService.js';
import { verifyCsrfTokens } from '../middleware/csrf.js';

export class AuthController {
  private cookieOptions() {
    return {
      httpOnly: true,
      secure: Boolean((config as any).isProduction ?? process.env.NODE_ENV === 'production'),
      sameSite: 'strict' as const,
      maxAge: config.sessionMaxAge ?? 24 * 60 * 60 * 1000,
      path: '/',
    };
  }

  private clearCookieOptions() {
    return {
      httpOnly: true,
      secure: Boolean((config as any).isProduction ?? process.env.NODE_ENV === 'production'),
      sameSite: 'strict' as const,
      path: '/',
    };
  }

  private csrfCookieOptions() {
    return {
      httpOnly: false,
      secure: Boolean((config as any).isProduction ?? process.env.NODE_ENV === 'production'),
      sameSite: 'strict' as const,
      maxAge: 60 * 60 * 24 * 1000,
      path: '/',
    };
  }

  // CSRF token validator middleware for state-changing requests
  protectedCsrf = (req: Request, res: Response, next: NextFunction): void => {
    // Allow safe methods (GET, HEAD, etc.)
    if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH' && req.method !== 'DELETE') {
      return next();
    }

    // Bootstrap endpoints: login, register, adminLogin — allow without CSRF
    // on the initial request, but the server sets the CSRF cookie/token in the
    // response so the frontend can capture it for subsequent requests.
    const requestPath = (req.originalUrl || `${req.baseUrl || ''}${req.path || ''}`).split('?')[0];
    const bootstrapEndpoints: RegExp[] = [
      /^\/api\/auth\/login\/?$/,
      /^\/api\/auth\/register\/?$/,
      /^\/api\/auth\/admin-login\/?$/,
      /^\/login\/?$/,
      /^\/register\/?$/,
      /^\/admin-login\/?$/,
    ];

    const isBootstrapEndpoint = bootstrapEndpoints.some(pattern => pattern.test(requestPath));
    if (isBootstrapEndpoint) {
      return next();
    }

    // Public endpoints that don't need CSRF protection (me, but NOT logout)
    const publicEndpoints: RegExp[] = [
      /^\/api\/auth\/me\/?$/,
      /^\/me\/?$/,
    ];

    const isPublicEndpoint = publicEndpoints.some(pattern => pattern.test(requestPath));
    if (isPublicEndpoint) {
      return next();
    }

    // Validate that the header token matches the cookie token
    const csrfResult = verifyCsrfTokens(req);
    if (!csrfResult.valid) {
      res.status(403).json({ error: { code: 'CSRF_ERROR', message: csrfResult.message } });
      return;
    }

    next();
  };

  register = async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email and password are required' } });
      return;
    }

    try {
      const result = await authService.register(email, password);
      res.cookie('sessionToken', result.tokens.accessToken, this.cookieOptions());
      const csrfToken = crypto.randomBytes(32).toString('hex');
      res.cookie('csrfToken', csrfToken, this.csrfCookieOptions());
      res.status(201).json({ data: { user: result.user }, csrfToken });
      await auditService.log({
        actorId: result.user.id,
        action: 'user.register',
        entityType: 'user',
        entityId: result.user.id,
        oldValues: null,
        newValues: { email: result.user.email, role: result.user.role },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'REGISTRATION_ERROR', message: error.message } });
    }
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email and password are required' } });
      return;
    }

    try {
      const result = await authService.login(email, password);
      res.cookie('sessionToken', result.tokens.accessToken, this.cookieOptions());
      const csrfToken = crypto.randomBytes(32).toString('hex');
      res.cookie('csrfToken', csrfToken, this.csrfCookieOptions());
      res.status(200).json({ data: { user: result.user }, csrfToken });
      await auditService.log({
        actorId: result.user.id,
        action: 'user.login',
        entityType: 'user',
        entityId: result.user.id,
        oldValues: null,
        newValues: { email: result.user.email },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      await auditService.log({
        actorId: null,
        action: 'user.login.failed',
        entityType: 'user',
        entityId: null,
        oldValues: null,
        newValues: { email },
        ipAddress: req.ip ?? null,
      });
      res.status(401).json({ error: { code: 'AUTH_ERROR', message: error.message } });
    }
  };

  adminLogin = async (req: Request, res: Response): Promise<void> => {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Username and password are required' } });
      return;
    }

    try {
      const result = await authService.loginByUsername(
        username,
        password,
        'super_admin'
      );

      if (result.user.role !== 'super_admin') {
        res.status(403).json({ error: { code: 'INSUFFICIENT_PERMISSIONS', message: 'Admin access required: super_admin role' } });
        return;
      }

      res.cookie('sessionToken', result.tokens.accessToken, this.cookieOptions());
      const csrfToken = crypto.randomBytes(32).toString('hex');
      res.cookie('csrfToken', csrfToken, this.csrfCookieOptions());
      res.status(200).json({ data: { user: result.user }, csrfToken });
      await auditService.log({
        actorId: result.user.id,
        action: 'user.admin_login',
        entityType: 'user',
        entityId: result.user.id,
        oldValues: null,
        newValues: { email: result.user.email, role: result.user.role },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      await auditService.log({
        actorId: null,
        action: 'user.admin_login.failed',
        entityType: 'user',
        entityId: null,
        oldValues: null,
        newValues: { username },
        ipAddress: req.ip ?? null,
      });
      const statusCode =
        typeof error?.statusCode === 'number' ? error.statusCode : 401;
      const code = typeof error?.code === 'string' ? error.code : 'AUTH_ERROR';
      res.status(statusCode).json({ error: { code, message: error.message } });
    }
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const actorId = (req as any).user?.id ?? null;
    // Increment session version to invalidate the issued JWT
    if (actorId) {
      await authService.incrementSessionVersion(actorId);
    }
    res.clearCookie('sessionToken', this.clearCookieOptions());
    res.clearCookie('csrfToken', this.clearCookieOptions());
    res.status(200).json({ data: { message: 'Logged out successfully' } });
    await auditService.log({
      actorId,
      action: 'user.logout',
      entityType: 'user',
      entityId: actorId,
      oldValues: null,
      newValues: null,
      ipAddress: req.ip ?? null,
    });
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!(req as any).user) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
      return;
    }
    res.status(200).json({ data: { user: (req as any).user } });
  };

  requestPasswordReset = async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;

    if (!email) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email is required' } });
      return;
    }

    try {
      const result = await authService.requestPasswordReset(email, req.ip ?? null);
      res.status(200).json({ data: result });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'RESET_REQUEST_ERROR', message: error.message } });
    }
  };

  confirmPasswordReset = async (req: Request, res: Response): Promise<void> => {
    const { token, password } = req.body;

    if (!token || !password) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Token and password are required' } });
      return;
    }

    try {
      const result = await authService.confirmPasswordReset(token, password);
      res.status(200).json({ data: result });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'RESET_CONFIRM_ERROR', message: error.message } });
    }
  };
};

export const authController = new AuthController();