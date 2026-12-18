import { PoolClient, QueryResult } from 'pg';
import { query } from '../utils/db';
import { toCamelCaseObject } from '../utils/caseMapper';

export abstract class BaseRepository<T> {
  protected tableName: string;
  protected idColumn: string = 'id';

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  async findById(id: string): Promise<T | null> {
    const result: QueryResult = await query(
      `SELECT * FROM ${this.tableName} WHERE ${this.idColumn} = $1`,
      [id]
    );
    return (result.rows[0] ? toCamelCaseObject(result.rows[0]) : null);
  }

  async findAll(): Promise<T[]> {
    const result: QueryResult = await query(
      `SELECT * FROM ${this.tableName} ORDER BY ${this.idColumn}`
    );
    return result.rows.map((row) => toCamelCaseObject(row));
  }

  async create(data: Record<string, unknown>): Promise<T> {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    const columnList = columns.join(', ');

    const result: QueryResult = await query(
      `INSERT INTO ${this.tableName} (${columnList}) VALUES (${placeholders}) RETURNING *`,
      values
    );
    return toCamelCaseObject(result.rows[0]);
  }

  async update(id: string, data: Record<string, unknown>): Promise<T | null> {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const setClause = columns
      .map((col, i) => `${col} = $${i + 2}`)
      .join(', ');

    const result: QueryResult = await query(
      `UPDATE ${this.tableName} SET ${setClause} WHERE ${this.idColumn} = $1 RETURNING *`,
      [id, ...values]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async delete(id: string): Promise<boolean> {
    const result: QueryResult = await query(
      `DELETE FROM ${this.tableName} WHERE ${this.idColumn} = $1`,
      [id]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async count(whereClause: string = '1=1', params: unknown[] = []): Promise<number> {
    const result: QueryResult = await query(
      `SELECT COUNT(*) FROM ${this.tableName} WHERE ${whereClause}`,
      params
    );
    return parseInt(result.rows[0].count, 10);
  }

  protected async queryRaw(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult> {
    return query(text, params);
  }
}
