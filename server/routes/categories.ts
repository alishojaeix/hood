import { Router } from 'express';
import { categoryController } from '../controllers/categoryController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public routes
router.get('/', categoryController.getAll);
router.get('/:id', categoryController.getById);

// Admin routes
router.post('/', authenticate, authorize('super_admin'), categoryController.create);
router.put('/:id', authenticate, authorize('super_admin'), categoryController.update);
router.delete('/:id', authenticate, authorize('super_admin'), categoryController.delete);

export default router;
