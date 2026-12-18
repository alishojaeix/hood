import { Request, Response } from 'express';
import { authService } from '../services/authService';
import { authRateLimiter } from '../middleware/rateLimiter';
import { UserRole } from '../types';
import { auditService } from '../services/auditService';

export class AuthController {
  register = async (req: Request, res: Response): Promise<void> => {
    const { email, password, role } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email and password are required' } });
      return;
    }

    try {
      const result = await authService.register(email, password, role as UserRole);
      res.cookie('sessionToken', result.tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000,
        path: '/',
      });
      res.status(201).json({ user: result.user });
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
      res.status(400).json({
        error: { code: 'REGISTRATION_ERROR', message: error.message },
      });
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
      res.cookie('sessionToken', result.tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000,
        path: '/',
      });
      res.status(200).json({ user: result.user });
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
      res.status(401).json({
        error: { code: 'AUTH_ERROR', message: error.message },
      });
    }
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const actorId = (req as any).user?.id ?? null;
    res.clearCookie('sessionToken', { path: '/' });
    res.status(200).json({ message: 'Logged out successfully' });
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
    res.status(200).json({ user: (req as any).user });
  };

  requestPasswordReset = async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;

    if (!email) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Email is required' },
      });
      return;
    }

    try {
      const result = await authService.requestPasswordReset(
        email,
        req.ip ?? null
      );
      res.status(200).json(result);
    } catch (error: any) {
      res.status(500).json({
        error: { code: 'RESET_REQUEST_ERROR', message: error.message },
      });
    }
  };

  confirmPasswordReset = async (req: Request, res: Response): Promise<void> => {
    const { token, password } = req.body;

    if (!token || !password) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Token and password are required' },
      });
      return;
    }

    try {
      const result = await authService.confirmPasswordReset(token, password);
      res.status(200).json(result);
      await auditService.log({
        actorId: null,
        action: 'user.password_reset',
        entityType: 'user',
        entityId: null,
        oldValues: null,
        newValues: null,
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(400).json({
        error: { code: 'RESET_CONFIRM_ERROR', message: error.message },
      });
    }
  };
}

export const authController = new AuthController();
