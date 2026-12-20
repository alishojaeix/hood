import { Router } from 'express';
import { AuthController } from '../controllers/authController.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
const authController = new AuthController();

// Apply CSRF protection to all auth routes.
// The protectedCsrf middleware handles bootstrap exceptions:
//   - login, register, adminLogin: allow first request (CSRF cookie/token set in response)
//   - logout: requires valid CSRF token (no longer exempted)
//   - me: public, no CSRF required
router.post('/register', authRateLimiter, authController.protectedCsrf, authController.register);
router.post('/login', authRateLimiter, authController.protectedCsrf, authController.login);
router.post('/admin-login', authRateLimiter, authController.protectedCsrf, authController.adminLogin);
router.post('/logout', authenticate, authController.protectedCsrf, authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/password-reset/request', authRateLimiter, authController.protectedCsrf, authController.requestPasswordReset);
router.post('/password-reset/confirm', authRateLimiter, authController.protectedCsrf, authController.confirmPasswordReset);

export default router;