import { PoolClient, QueryResult } from 'pg';
import { query } from '../utils/db.js';
import { toCamelCaseObject, toSnakeCase } from '../utils/caseMapper.js';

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

  private normalizeData(
    data: Record<string, unknown>,
    includeUndefined = false
  ): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if (!includeUndefined && value === undefined) continue;
      normalized[toSnakeCase(key)] = value;
    }
    return normalized;
  }

  async create(data: Record<string, unknown>): Promise<T> {
    const normalized = this.normalizeData(data);
    const columns = Object.keys(normalized);
    const values = Object.values(normalized);
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    const columnList = columns.join(', ');

    const result: QueryResult = await query(
      `INSERT INTO ${this.tableName} (${columnList}) VALUES (${placeholders}) RETURNING *`,
      values
    );
    return toCamelCaseObject(result.rows[0]);
  }

  async update(id: string, data: Record<string, unknown>): Promise<T | null> {
    const normalized = this.normalizeData(data);
    const columns = Object.keys(normalized);
    if (columns.length === 0) {
      return this.findById(id);
    }
    const values = Object.values(normalized);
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
