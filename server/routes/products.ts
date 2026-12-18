import { Router } from 'express';
import { productController } from '../controllers/productController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public routes
router.get('/', productController.getAll);
router.get('/:id', productController.getById);
router.get('/slug/:slug', productController.getBySlug);

// Admin routes
router.post('/', authenticate, authorize('super_admin', 'administrator', 'editor'), productController.create);
router.put('/:id', authenticate, authorize('super_admin', 'administrator', 'editor'), productController.update);
router.delete('/:id', authenticate, authorize('super_admin', 'administrator'), productController.delete);

export default router;
