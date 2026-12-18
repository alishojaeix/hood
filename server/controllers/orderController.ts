import { Request, Response } from 'express';
import { orderRepository } from '../repositories/orderRepository';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { UserRole } from '../types';
import { auditService } from '../services/auditService';
import { mapOrderToApi } from '../utils/apiMappers';

// Valid order status transitions
const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  reviewing: ['completed', 'suspended', 'cancelled'],
  completed: [],
  suspended: ['reviewing', 'cancelled'],
  cancelled: [],
};

// Valid payment status transitions
const VALID_PAYMENT_TRANSITIONS: Record<string, string[]> = {
  pending: ['pending_receipt', 'paid'],
  pending_receipt: ['paid'],
  paid: [],
};

export class OrderController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const { search, orderStatus, paymentStatus, page, limit } = req.query;

    const filters: any = {};
    if (search) filters.search = String(search);
    if (orderStatus) filters.orderStatus = String(orderStatus);
    if (paymentStatus) filters.paymentStatus = String(paymentStatus);

    const pageNum = page ? parseInt(String(page), 10) : 1;
    const limitNum = limit ? parseInt(String(limit), 10) : 20;

    const result = await orderRepository.searchAndPaginate(filters, pageNum, limitNum);
    res.status(200).json({
      data: result.data.map((o) => mapOrderToApi(o)),
      total: result.total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(result.total / limitNum),
    });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const order = await orderRepository.findById(req.params.id);
    if (!order) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
      return;
    }
    res.status(200).json({ data: mapOrderToApi(order) });
  };

  getByOrderNumber = async (req: Request, res: Response): Promise<void> => {
    const order = await orderRepository.findByOrderNumber(req.params.orderNumber);
    if (!order) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
      return;
    }
    res.status(200).json({ data: mapOrderToApi(order) });
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const { orderStatus, paymentStatus, shippingStatus, adminNote } = req.body;

    try {
      const existing = await orderRepository.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      // Validate order status transition
      if (orderStatus && orderStatus !== existing.orderStatus) {
        const allowed = VALID_ORDER_TRANSITIONS[existing.orderStatus] ?? [];
        if (!allowed.includes(orderStatus)) {
          res.status(400).json({
            error: {
              code: 'INVALID_TRANSITION',
              message: `Cannot transition order from ${existing.orderStatus} to ${orderStatus}`,
            },
          });
          return;
        }
      }

      // Validate payment status transition
      if (paymentStatus && paymentStatus !== existing.paymentStatus) {
        const allowed = VALID_PAYMENT_TRANSITIONS[existing.paymentStatus] ?? [];
        if (!allowed.includes(paymentStatus)) {
          res.status(400).json({
            error: {
              code: 'INVALID_TRANSITION',
              message: `Cannot transition payment from ${existing.paymentStatus} to ${paymentStatus}`,
            },
          });
          return;
        }
      }

      const order = await orderRepository.update(req.params.id, {
        orderStatus,
        paymentStatus,
        shippingStatus,
        adminNote,
      });

      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'order.update_status',
        entityType: 'order',
        entityId: req.params.id,
        oldValues: {
          orderStatus: existing.orderStatus,
          paymentStatus: existing.paymentStatus,
          shippingStatus: existing.shippingStatus,
        },
        newValues: { orderStatus, paymentStatus, shippingStatus, adminNote },
        ipAddress: req.ip ?? null,
      });

      res.status(200).json({ data: mapOrderToApi(order) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { idempotencyKey, ...orderData } = req.body;

      // Idempotency: check if order with this key already exists
      if (idempotencyKey) {
        const existing = await orderRepository.findByIdempotencyKey(idempotencyKey);
        if (existing) {
          res.status(200).json({ data: mapOrderToApi(existing) });
          return;
        }
      }

      const order = await orderRepository.create({
        ...orderData,
        idempotencyKey,
      });

      res.status(201).json({ data: mapOrderToApi(order) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };
}

export const orderController = new OrderController();
