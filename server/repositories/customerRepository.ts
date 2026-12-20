import { BaseRepository } from './baseRepository.js';
import { query } from '../utils/db.js';
import { Customer } from '../types/index.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';

export interface CustomerRow extends Customer {
  id: string;
}

export class CustomerRepository extends BaseRepository<CustomerRow> {
  constructor() {
    super('customers');
  }

  async findByEmail(email: string): Promise<CustomerRow | null> {
    const result = await query(
      'SELECT * FROM customers WHERE email = $1',
      [email]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findByPhone(phone: string): Promise<CustomerRow | null> {
    const result = await query(
      'SELECT * FROM customers WHERE phone = $1',
      [phone]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async searchAndPaginate(
    search: string | undefined,
    page: number,
    limit: number
  ): Promise<{ data: CustomerRow[]; total: number }> {
    let whereSql = '1=1';
    const params: unknown[] = [];
    let paramIndex = 1;

    if (search) {
      whereSql += ` AND (name ILIKE $${paramIndex} OR phone ILIKE $${paramIndex} OR email ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    const offset = (page - 1) * limit;

    const dataResult = await query(
      `SELECT * FROM customers WHERE ${whereSql} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*) FROM customers WHERE ${whereSql}`,
      params
    );

    return {
      data: dataResult.rows.map((row) => toCamelCaseObject(row)),
      total: parseInt(countResult.rows[0].count, 10),
    };
  }
}

export const customerRepository = new CustomerRepository();
