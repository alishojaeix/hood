import { Router } from 'express';
import { authController } from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimiter';

const router = Router();

router.post('/register', authRateLimiter, authController.register);
router.post('/login', authRateLimiter, authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/password-reset/request', authRateLimiter, authController.requestPasswordReset);
router.post('/password-reset/confirm', authRateLimiter, authController.confirmPasswordReset);

export default router;
