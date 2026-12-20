import { BaseRepository } from './baseRepository.js';
import { query } from '../utils/db.js';
import { User, UserRole } from '../types/index.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';

export class UserRepository extends BaseRepository<User> {
  constructor() {
    super('users');
  }

  async findByEmail(email: string): Promise<User | null> {
    const result = await query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findByUsername(username: string): Promise<User | null> {
    const result = await query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async create(userData: {
    email: string;
    passwordHash: string;
    role?: UserRole;
  }): Promise<User> {
    const result = await query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [userData.email, userData.passwordHash, userData.role || 'customer']
    );
    return toCamelCaseObject(result.rows[0]);
  }

  async updateRole(id: string, role: UserRole): Promise<User | null> {
    const result = await query(
      'UPDATE users SET role = $2 WHERE id = $1 RETURNING *',
      [id, role]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async deactivate(id: string): Promise<boolean> {
    const result = await query(
      'UPDATE users SET is_active = false WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async updatePassword(id: string, passwordHash: string): Promise<boolean> {
    const result = await query(
      'UPDATE users SET password_hash = $2 WHERE id = $1',
      [id, passwordHash]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async updateSessionVersion(id: string, version: number): Promise<boolean> {
    const result = await query(
      'UPDATE users SET session_version = $2 WHERE id = $1',
      [id, version]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getUserSessionVersion(userId: string): Promise<number> {
    const result = await query(
      'SELECT session_version FROM users WHERE id = $1',
      [userId]
    );
    if (result.rows.length === 0 || !result.rows[0].session_version) {
      return 0;
    }
    return parseInt(result.rows[0].session_version, 10);
  }
}
