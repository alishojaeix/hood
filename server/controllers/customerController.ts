import { Request, Response } from 'express';
import { customerRepository } from '../repositories/customerRepository';
import { authenticate, authorize } from '../middleware/auth';
import { UserRole } from '../types';
import { mapCustomerToApi } from '../utils/apiMappers';

export class CustomerController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const { search, page, limit } = req.query;
    const pageNum = page ? parseInt(String(page), 10) : 1;
    const limitNum = limit ? parseInt(String(limit), 10) : 20;
    const result = await customerRepository.searchAndPaginate(search ? String(search) : undefined, pageNum, limitNum);
    res.status(200).json({
      data: result.data.map((c) => mapCustomerToApi(c)),
      total: result.total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(result.total / limitNum),
    });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const customer = await customerRepository.findById(req.params.id);
    if (!customer) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
      return;
    }
    res.status(200).json({ data: mapCustomerToApi(customer) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const customer = await customerRepository.update(req.params.id, req.body);
      if (!customer) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
        return;
      }
      res.status(200).json({ data: mapCustomerToApi(customer) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  toggleBlock = async (req: Request, res: Response): Promise<void> => {
    const { status } = req.body;
    try {
      const customer = await customerRepository.update(req.params.id, { status });
      if (!customer) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
        return;
      }
      res.status(200).json({ data: mapCustomerToApi(customer) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const customerController = new CustomerController();
