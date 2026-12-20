import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../utils/db.js';
import { config } from '../config/index.js';
import { UserRepository } from '../repositories/userRepository.js';
import { UserRole } from '../types/index.js';
import { passwordResetTokenRepository } from '../repositories/passwordResetTokenRepository.js';
import { emailService } from '../services/emailService.js';

const userRepository = new UserRepository();

export interface TokenPayload {
  id: string;
  email: string;
  role: UserRole;
  sessionVersion: number;
}

export class AuthService {
  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, config.bcryptCost);
  }

  async comparePassword(
    plainPassword: string,
    hashedPassword: string
  ): Promise<boolean> {
    return bcrypt.compare(plainPassword, hashedPassword);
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

  async updateSessionVersion(userId: string, version: number): Promise<boolean> {
    const result = await query(
      'UPDATE users SET session_version = $2 WHERE id = $1',
      [userId, version]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async incrementSessionVersion(userId: string): Promise<void> {
    const newSessionVersion = (await this.getUserSessionVersion(userId)) + 1;
    await this.updateSessionVersion(userId, newSessionVersion);
  }

  generateTokens(payload: TokenPayload): { accessToken: string } {
    const accessToken = jwt.sign(
      { id: payload.id, email: payload.email, role: payload.role, sessionVersion: payload.sessionVersion },
      config.sessionSecret,
      { expiresIn: '24h' }
    );
    return { accessToken };
  }

  async register(email: string, password: string) {
    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new Error('User already exists');
    }

    // The role field is ignored from the request body; always create customer accounts.
    // Public self-registration is restricted to the least-privileged role: customer.
    const passwordHash = await this.hashPassword(password);
    const user = await userRepository.create({
      email,
      passwordHash,
      role: 'customer' as UserRole,
    });

    const { passwordHash: _, ...userWithoutHash } = user;
    const tokens = this.generateTokens({
      id: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: 0,
    });

    return { user: userWithoutHash, tokens };
  }

  async login(email: string, password: string) {
    const user = await userRepository.findByEmail(email);
    if (!user) {
      throw new Error('Invalid credentials');
    }

    if (!user.isActive) {
      throw new Error('Account is deactivated');
    }

    const isValid = await this.comparePassword(password, user.passwordHash);
    if (!isValid) {
      throw new Error('Invalid credentials');
    }

    // Public email/password login is for customer accounts. Staff and the
    // owner must authenticate through the username-based admin login flow.
    if (user.role !== 'customer') {
      throw new Error('Invalid credentials');
    }

    // Increment session version to invalidate any previous tokens
    await this.incrementSessionVersion(user.id);

    const tokens = this.generateTokens({
      id: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: (await this.getUserSessionVersion(user.id)),
    });

    const { passwordHash: _, ...userWithoutHash } = user;
    return { user: userWithoutHash, tokens };
  }

  async loginByUsername(
    username: string,
    password: string,
    requiredRole?: UserRole
  ) {
    const user = await userRepository.findByUsername(username);
    if (!user) {
      throw new Error('Invalid credentials');
    }

    if (!user.isActive) {
      throw new Error('Account is deactivated');
    }

    const isValid = await this.comparePassword(password, user.passwordHash);
    if (!isValid) {
      throw new Error('Invalid credentials');
    }

    // Validate the required role BEFORE rotating session_version or issuing
    // tokens, so a non-admin account cannot mutate its session state here.
    if (requiredRole && user.role !== requiredRole) {
      const error = new Error('Admin access required: super_admin role') as Error & {
        statusCode?: number;
        code?: string;
      };
      error.statusCode = 403;
      error.code = 'INSUFFICIENT_PERMISSIONS';
      throw error;
    }

    // Increment session version to invalidate any previous tokens
    await this.incrementSessionVersion(user.id);

    const tokens = this.generateTokens({
      id: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: (await this.getUserSessionVersion(user.id)),
    });

    const { passwordHash: _, ...userWithoutHash } = user;
    return { user: userWithoutHash, tokens };
  }

  async requestPasswordReset(email: string, ipAddress: string | null) {
    // Generic response: never reveal whether email exists
    const user = await userRepository.findByEmail(email);
    if (user) {
      const reset = await passwordResetTokenRepository.create(
        user.id,
        ipAddress
      );
      const resetUrl = `${config.frontendUrl}/reset-password?token=${reset.token}`;
      await emailService.sendPasswordReset(user.email, resetUrl);
    }
    // Always return success to prevent email enumeration
    return { message: 'If an account exists, a reset link has been sent' };
  }

  async verifyPasswordResetToken(token: string) {
    const reset = await passwordResetTokenRepository.findValid(token);
    if (!reset) {
      throw new Error('Invalid or expired reset token');
    }
    return { userId: reset.userId };
  }

  async confirmPasswordReset(token: string, newPassword: string) {
    const reset = await passwordResetTokenRepository.findValid(token);
    if (!reset) {
      throw new Error('Invalid or expired reset token');
    }

    const passwordHash = await this.hashPassword(newPassword);
    await userRepository.updatePassword(reset.userId, passwordHash);
    await passwordResetTokenRepository.markUsed(reset.id);

    return { message: 'Password has been reset successfully' };
  }
}

export const authService = new AuthService();