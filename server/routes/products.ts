import { Router } from 'express';
import { productController } from '../controllers/productController.js';
import { authenticate, authorize, optionalAuth } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';
import { productMediaRouter } from './productMedia.js';

const router = Router();

// Public routes (optionalAuth lets staff see non-published products)
router.get('/', optionalAuth, productController.getAll);
router.get('/:id', optionalAuth, productController.getById);
router.get('/slug/:slug', optionalAuth, productController.getBySlug);

// Customer - purchased products
router.get('/me/purchased', authenticate, authorize('customer'), productController.getPurchased);

// Admin routes
router.post('/', authenticate, authorize('super_admin'), csrfProtection, productController.create);
router.put('/:id', authenticate, authorize('super_admin'), csrfProtection, productController.update);
router.delete('/:id', authenticate, authorize('super_admin'), csrfProtection, productController.delete);

// Product media (per-product): /api/products/:productId/media/...
router.use('/:productId/media', productMediaRouter);

export default router;
