import { Request, Response } from 'express';
import { authService } from '../services/authService';
import { authRateLimiter } from '../middleware/rateLimiter';
import { UserRole } from '../types';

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
    } catch (error: any) {
      res.status(401).json({
        error: { code: 'AUTH_ERROR', message: error.message },
      });
    }
  };

  logout = async (_req: Request, res: Response): Promise<void> => {
    res.clearCookie('sessionToken', { path: '/' });
    res.status(200).json({ message: 'Logged out successfully' });
  };

  me = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json({ user: (req as any).user });
  };
}

export const authController = new AuthController();
