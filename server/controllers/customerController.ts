import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { customerRepository } from '../repositories/customerRepository.js';
import { mapCustomerToApi } from '../utils/apiMappers.js';
import { normalizeIsoTimestamp } from '../utils/dateNormalizer.js';

const VALID_CUSTOMER_STATUSES = ['active', 'needs_approval', 'blocked'];

function pickDefined(source: Record<string, any>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined) return source[key];
  }
  return undefined;
}

function extractCustomerPatch(body: Record<string, any>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const assign = (key: string, value: unknown) => {
    if (value !== undefined) patch[key] = value;
  };

  if (body.name !== undefined) assign('name', String(body.name ?? '').trim());
  if (body.phone !== undefined) assign('phone', String(body.phone ?? '').trim());
  if (body.email !== undefined) assign('email', String(body.email ?? '').trim());
  if (body.tier !== undefined) assign('tier', body.tier == null ? null : String(body.tier));

  const status = pickDefined(body, ['status']);
  if (status !== undefined) {
    if (!VALID_CUSTOMER_STATUSES.includes(String(status))) {
      throw Object.assign(new Error('Invalid customer status'), { statusCode: 400 });
    }
    assign('status', String(status));
  }

  const adminNote = pickDefined(body, ['adminNote', 'admin_note']);
  if (adminNote !== undefined) assign('adminNote', adminNote == null ? null : String(adminNote));

  const orderCount = pickDefined(body, ['orderCount', 'order_count']);
  if (orderCount !== undefined) assign('orderCount', Math.max(0, Math.floor(Number(orderCount) || 0)));

  const totalSpentToman = pickDefined(body, ['totalSpentToman', 'total_spent_toman']);
  const totalSpent = pickDefined(body, ['totalSpent', 'total_spent']);
  if (totalSpentToman !== undefined) {
    assign('totalSpentToman', Math.max(0, Math.round(Number(totalSpentToman) || 0)));
  } else if (totalSpent !== undefined) {
    assign('totalSpentToman', Math.max(0, Math.round(Number(totalSpent) || 0)));
  }

  const lastOrderDate = pickDefined(body, ['lastOrderDate', 'last_order_date']);
  if (lastOrderDate !== undefined) {
    if (lastOrderDate === null || lastOrderDate === '') {
      assign('lastOrderDate', null);
    } else {
      const parsed = normalizeIsoTimestamp(lastOrderDate);
      if (!parsed) {
        throw Object.assign(new Error('Invalid lastOrderDate'), { statusCode: 400 });
      }
      assign('lastOrderDate', parsed);
    }
  }

  return patch;
}

export class CustomerController {
  /** GET /api/customers/me — authenticated customer's own profile. */
  me = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user || req.user.role !== 'customer') {
        res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Customer access required' } });
        return;
      }
      const customer = await customerRepository.findByEmail(req.user.email);
      if (!customer) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer profile not found' } });
        return;
      }
      res.status(200).json({ data: mapCustomerToApi(customer) });
    } catch (error: any) {
      console.error('[customer.me]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load customer profile' } });
    }
  };

  getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const { search, page, limit } = req.query;
      const pageNum = Math.max(1, page ? parseInt(String(page), 10) || 1 : 1);
      const limitNum = Math.min(200, Math.max(1, limit ? parseInt(String(limit), 10) || 20 : 20));
      const result = await customerRepository.searchAndPaginate(
        search ? String(search) : undefined,
        pageNum,
        limitNum
      );
      res.status(200).json({
        data: result.data.map((c) => mapCustomerToApi(c)),
        total: result.total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(result.total / limitNum),
      });
    } catch (error: any) {
      console.error('[customer.getAll]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load customers' } });
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const customer = await customerRepository.findById(req.params.id);
      if (!customer) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
        return;
      }
      res.status(200).json({ data: mapCustomerToApi(customer) });
    } catch (error: any) {
      console.error('[customer.getById]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load customer' } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const patch = extractCustomerPatch(req.body ?? {});
      const customer = await customerRepository.update(req.params.id, patch);
      if (!customer) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
        return;
      }
      res.status(200).json({ data: mapCustomerToApi(customer) });
    } catch (error: any) {
      const status = error?.statusCode === 400 ? 400 : 400;
      const code = error?.statusCode === 400 ? 'VALIDATION_ERROR' : 'UPDATE_ERROR';
      res.status(status).json({ error: { code, message: error.message } });
    }
  };

  toggleBlock = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const rawStatus = pickDefined(body, ['status']);
      const status =
        rawStatus !== undefined
          ? String(rawStatus)
          : body.blocked !== undefined
          ? body.blocked
            ? 'blocked'
            : 'active'
          : '';
      if (!VALID_CUSTOMER_STATUSES.includes(status)) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Invalid customer status' },
        });
        return;
      }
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


