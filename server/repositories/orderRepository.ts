import { BaseRepository } from './baseRepository.js';
import { query } from '../utils/db.js';
import { Order, OrderFilters } from '../types/index.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';

export interface OrderRow extends Order {
  id: string;
}

const ORDER_SELECT = `
  SELECT o.*,
    COALESCE(
      (SELECT string_agg(oi.product_name, ' + ' ORDER BY oi.created_at)
       FROM order_items oi WHERE oi.order_id = o.id),
      ''
    ) AS product_name,
    COALESCE(
      (SELECT SUM(oi.quantity)::int FROM order_items oi WHERE oi.order_id = o.id),
      0
    ) AS quantity
  FROM orders o
`;

export class OrderRepository extends BaseRepository<OrderRow> {
  constructor() {
    super('orders');
  }

  async findById(id: string): Promise<OrderRow | null> {
    const result = await query(`${ORDER_SELECT} WHERE o.id = $1`, [id]);
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findByOrderNumber(orderNumber: string): Promise<OrderRow | null> {
    const result = await query(`${ORDER_SELECT} WHERE o.order_number = $1`, [orderNumber]);
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<OrderRow | null> {
    const result = await query(`${ORDER_SELECT} WHERE o.idempotency_key = $1`, [
      idempotencyKey,
    ]);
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
      whereSql += ` AND (o.order_number ILIKE $${paramIndex} OR o.customer_name ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters.orderStatus) {
      whereSql += ` AND o.order_status = $${paramIndex}`;
      params.push(filters.orderStatus);
      paramIndex++;
    }

    if (filters.paymentStatus) {
      whereSql += ` AND o.payment_status = $${paramIndex}`;
      params.push(filters.paymentStatus);
      paramIndex++;
    }

    const offset = (page - 1) * limit;

    const dataResult = await query(
      `${ORDER_SELECT} WHERE ${whereSql} ORDER BY o.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*) FROM orders o WHERE ${whereSql}`,
      params
    );

    return {
      data: dataResult.rows.map((row) => toCamelCaseObject(row)),
      total: parseInt(countResult.rows[0].count, 10),
    };
  }
}

export const orderRepository = new OrderRepository();
