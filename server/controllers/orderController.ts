import { Request, Response } from 'express';
import { orderRepository } from '../repositories/orderRepository';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { UserRole } from '../types';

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
    res.status(200).json(result);
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const order = await orderRepository.findById(req.params.id);
    if (!order) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
      return;
    }
    res.status(200).json({ data: order });
  };

  getByOrderNumber = async (req: Request, res: Response): Promise<void> => {
    const order = await orderRepository.findByOrderNumber(req.params.orderNumber);
    if (!order) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
      return;
    }
    res.status(200).json({ data: order });
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const { orderStatus, paymentStatus, shippingStatus, adminNote } = req.body;
    try {
      const order = await orderRepository.update(req.params.id, {
        orderStatus,
        paymentStatus,
        shippingStatus,
        adminNote,
      });
      if (!order) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }
      res.status(200).json({ data: order });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const order = await orderRepository.create(req.body);
      res.status(201).json({ data: order });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };
}

export const orderController = new OrderController();
