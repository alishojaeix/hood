import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserRepository } from '../repositories/userRepository';
import { UserRole } from '../types';

const userRepository = new UserRepository();

export interface TokenPayload {
  id: string;
  email: string;
  role: UserRole;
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

  generateTokens(payload: TokenPayload): { accessToken: string } {
    const accessToken = jwt.sign(
      { id: payload.id, email: payload.email, role: payload.role },
      config.sessionSecret,
      { expiresIn: '24h' }
    );
    return { accessToken };
  }

  async register(email: string, password: string, role: UserRole = 'editor') {
    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new Error('User already exists');
    }

    const passwordHash = await this.hashPassword(password);
    const user = await userRepository.create({
      email,
      passwordHash,
      role,
    });

    const { passwordHash: _, ...userWithoutHash } = user;
    const tokens = this.generateTokens({
      id: user.id,
      email: user.email,
      role: user.role,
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

    const tokens = this.generateTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    const { passwordHash: _, ...userWithoutHash } = user;
    return { user: userWithoutHash, tokens };
  }
}

export const authService = new AuthService();
