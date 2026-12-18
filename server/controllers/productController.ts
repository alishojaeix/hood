import { Request, Response } from 'express';
import { productRepository } from '../repositories/productRepository';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { UserRole } from '../types';
import { auditService } from '../services/auditService';

export class ProductController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const { search, category, status, featured, bestseller, inStock, page, limit } = req.query;

    const filters: any = {};
    if (search) filters.search = String(search);
    if (category) filters.category = String(category);
    if (status) filters.status = String(status);
    if (featured !== undefined) filters.featured = featured === 'true';
    if (bestseller !== undefined) filters.bestseller = bestseller === 'true';
    if (inStock !== undefined) filters.inStock = inStock === 'true';

    const pageNum = page ? parseInt(String(page), 10) : 1;
    const limitNum = limit ? parseInt(String(limit), 10) : 12;

    if (filters.status === 'published' || !filters.status) {
      const result = await productRepository.findPublished(filters);
      res.status(200).json({ data: result, total: result.length, page: pageNum, limit: limitNum, totalPages: Math.ceil(result.length / limitNum) });
    } else {
      const result = await productRepository.searchAndPaginate(filters, pageNum, limitNum);
      res.status(200).json(result);
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const product = await productRepository.findById(req.params.id);
    if (!product) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
      return;
    }
    res.status(200).json({ data: product });
  };

  getBySlug = async (req: Request, res: Response): Promise<void> => {
    const product = await productRepository.findBySlug(req.params.slug);
    if (!product) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
      return;
    }
    res.status(200).json({ data: product });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const product = await productRepository.create(req.body);
      res.status(201).json({ data: product });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'product.create',
        entityType: 'product',
        entityId: product.id,
        oldValues: null,
        newValues: { name: product.name, sku: product.sku },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const product = await productRepository.update(req.params.id, req.body);
      if (!product) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      res.status(200).json({ data: product });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'product.update',
        entityType: 'product',
        entityId: req.params.id,
        oldValues: null,
        newValues: req.body,
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    try {
      const deleted = await productRepository.delete(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      res.status(200).json({ message: 'Product deleted' });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'product.delete',
        entityType: 'product',
        entityId: req.params.id,
        oldValues: null,
        newValues: null,
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'DELETE_ERROR', message: error.message } });
    }
  };
}

export const productController = new ProductController();
