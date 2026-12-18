import { BaseRepository } from './baseRepository';
import { query } from '../utils/db';
import { Order, OrderFilters } from '../types';
import { toCamelCaseObject } from '../utils/caseMapper';

export interface OrderRow extends Order {
  id: string;
}

export class OrderRepository extends BaseRepository<OrderRow> {
  constructor() {
    super('orders');
  }

  async findByOrderNumber(orderNumber: string): Promise<OrderRow | null> {
    const result = await query(
      'SELECT * FROM orders WHERE order_number = $1',
      [orderNumber]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<OrderRow | null> {
    const result = await query(
      'SELECT * FROM orders WHERE idempotency_key = $1',
      [idempotencyKey]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async searchAndPaginate(
    filters: OrderFilters,
    page: number,
    limit: number
  ): Promise<{ data: OrderRow[]; total: number }> {
    let whereSql = '1=1';
    const params: unknown[] = [];
    let paramIndex = 1;

    if (filters.search) {
      whereSql += ` AND (order_number ILIKE $${paramIndex} OR customer_name ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters.orderStatus) {
      whereSql += ` AND order_status = $${paramIndex}`;
      params.push(filters.orderStatus);
      paramIndex++;
    }

    if (filters.paymentStatus) {
      whereSql += ` AND payment_status = $${paramIndex}`;
      params.push(filters.paymentStatus);
      paramIndex++;
    }

    const offset = (page - 1) * limit;

    const dataResult = await query(
      `SELECT * FROM orders WHERE ${whereSql} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*) FROM orders WHERE ${whereSql}`,
      params
    );

    return {
      data: dataResult.rows.map((row) => toCamelCaseObject(row)),
      total: parseInt(countResult.rows[0].count, 10),
    };
  }
}

export const orderRepository = new OrderRepository();
