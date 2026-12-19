import { Router } from 'express';
import { customerController } from '../controllers/customerController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Admin routes
router.get('/', authenticate, authorize('super_admin'), customerController.getAll);
router.get('/:id', authenticate, authorize('super_admin'), customerController.getById);
router.patch('/:id', authenticate, authorize('super_admin'), customerController.update);
router.patch('/:id/block', authenticate, authorize('super_admin'), customerController.toggleBlock);

export default router;
