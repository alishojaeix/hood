import { Router, Request, Response } from 'express';
import { upload, handleUploadError, deleteFile, getFileUrl } from '../middleware/upload';
import { authenticate, authorize } from '../middleware/auth';
import { query } from '../utils/db';

const router = Router();

// POST /api/uploads/product-image — upload a product image (admin)
router.post(
  '/product-image',
  authenticate,
  authorize('super_admin', 'administrator', 'editor'),
  upload.single('image'),
  handleUploadError,
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({
          error: { code: 'NO_FILE', message: 'No file uploaded' },
        });
        return;
      }

      const fileUrl = getFileUrl(req.file.filename);
      res.status(201).json({
        data: {
          filename: req.file.filename,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
          url: fileUrl,
          path: req.file.path,
        },
      });
    } catch (error: any) {
      res.status(500).json({
        error: { code: 'UPLOAD_ERROR', message: error.message },
      });
    }
  }
);

// POST /api/uploads/receipt — upload a payment receipt (authenticated)
router.post(
  '/receipt',
  authenticate,
  authorize('super_admin', 'administrator', 'editor', 'support'),
  upload.single('receipt'),
  handleUploadError,
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({
          error: { code: 'NO_FILE', message: 'No file uploaded' },
        });
        return;
      }

      const { orderId } = req.body;

      // Verify order exists
      const orderResult = await query(
        'SELECT id FROM orders WHERE id = $1',
        [orderId]
      );
      if (!orderResult.rows[0]) {
        // Clean up uploaded file
        deleteFile(req.file.path);
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Order not found' },
        });
        return;
      }

      // Store receipt metadata in database
      const result = await query(
        `INSERT INTO payment_receipts (order_id, file_name, file_path, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [orderId, req.file.originalname, req.file.path, req.file.mimetype, req.file.size]
      );

      // Update order with receipt info
      await query(
        `UPDATE orders SET receipt_file_name = $2, receipt_file_path = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [orderId, req.file.originalname, req.file.path]
      );

      res.status(201).json({
        data: result.rows[0],
      });
    } catch (error: any) {
      // Clean up uploaded file on error
      if (req.file) deleteFile(req.file.path);
      res.status(500).json({
        error: { code: 'UPLOAD_ERROR', message: error.message },
      });
    }
  }
);

// GET /api/uploads/receipts/:id — get a receipt (authorized access)
router.get(
  '/receipts/:id',
  authenticate,
  authorize('super_admin', 'administrator', 'editor', 'support'),
  async (req: Request, res: Response) => {
    try {
      const result = await query(
        'SELECT * FROM payment_receipts WHERE id = $1',
        [req.params.id]
      );
      if (!result.rows[0]) {
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Receipt not found' },
        });
        return;
      }
      res.status(200).json({ data: result.rows[0] });
    } catch (error: any) {
      res.status(500).json({
        error: { code: 'FETCH_ERROR', message: error.message },
      });
    }
  }
);

// DELETE /api/uploads/receipts/:id — delete a receipt (admin only)
router.delete(
  '/receipts/:id',
  authenticate,
  authorize('super_admin', 'administrator'),
  async (req: Request, res: Response) => {
    try {
      const result = await query(
        'SELECT * FROM payment_receipts WHERE id = $1',
        [req.params.id]
      );
      if (!result.rows[0]) {
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Receipt not found' },
        });
        return;
      }

      // Delete the physical file
      deleteFile(result.rows[0].file_path);

      // Delete the database record
      await query('DELETE FROM payment_receipts WHERE id = $1', [req.params.id]);

      res.status(200).json({
        data: { message: 'Receipt deleted' },
      });
    } catch (error: any) {
      res.status(500).json({
        error: { code: 'DELETE_ERROR', message: error.message },
      });
    }
  }
);

export default router;
