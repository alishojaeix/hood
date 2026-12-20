import { Router } from 'express';
import { categoryController } from '../controllers/categoryController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Public routes
router.get('/', categoryController.getAll);
router.get('/:id', categoryController.getById);

// Admin routes
router.post('/', authenticate, authorize('super_admin'), csrfProtection, categoryController.create);
router.put('/:id', authenticate, authorize('super_admin'), csrfProtection, categoryController.update);
router.delete('/:id', authenticate, authorize('super_admin'), csrfProtection, categoryController.delete);

export default router;
