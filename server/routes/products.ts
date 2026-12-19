import { Router } from 'express';
import { productController } from '../controllers/productController';
import { authenticate, authorize, optionalAuth } from '../middleware/auth';

const router = Router();

// Public routes (optionalAuth lets staff see non-published products)
router.get('/', optionalAuth, productController.getAll);
router.get('/:id', optionalAuth, productController.getById);
router.get('/slug/:slug', optionalAuth, productController.getBySlug);

// Admin routes
router.post('/', authenticate, authorize('super_admin'), productController.create);
router.put('/:id', authenticate, authorize('super_admin'), productController.update);
router.delete('/:id', authenticate, authorize('super_admin'), productController.delete);

export default router;
