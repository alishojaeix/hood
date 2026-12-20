import { query } from '../utils/db.js';
import { config } from '../config/index.js';
import * as crypto from 'crypto';

export interface PasswordResetToken {
  id: string;
  userId: string;
  token: string; // plain text token (only returned on creation)
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export class PasswordResetTokenRepository {
  async create(userId: string, ipAddress: string | null): Promise<PasswordResetToken> {
    // Generate a secure random token
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = await this.hashToken(token);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry

    // Invalidate any existing unused tokens for this user
    await query(
      'UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND used_at IS NULL',
      [userId]
    );

    const result = await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, ip_address)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, token_hash, expires_at, used_at, created_at`,
      [userId, tokenHash, expiresAt, ipAddress]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      token, // plain text - only returned once
      tokenHash: row.token_hash,
      expiresAt: new Date(row.expires_at),
      usedAt: row.used_at ? new Date(row.used_at) : null,
      createdAt: new Date(row.created_at),
    };
  }

  async findValid(token: string): Promise<PasswordResetToken | null> {
    const tokenHash = await this.hashToken(token);
    const result = await query(
      `SELECT id, user_id, token_hash, expires_at, used_at, created_at
       FROM password_reset_tokens
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP`,
      [tokenHash]
    );

    if (!result.rows[0]) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      token: '', // never return plain text on lookup
      tokenHash: row.token_hash,
      expiresAt: new Date(row.expires_at),
      usedAt: row.used_at ? new Date(row.used_at) : null,
      createdAt: new Date(row.created_at),
    };
  }

  async markUsed(tokenId: string): Promise<void> {
    await query(
      'UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [tokenId]
    );
  }

  private async hashToken(token: string): Promise<string> {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}

export const passwordResetTokenRepository = new PasswordResetTokenRepository();
