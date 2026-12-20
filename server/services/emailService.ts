import { config } from '../config/index.js';

export interface EmailService {
  sendPasswordReset(email: string, resetUrl: string): Promise<void>;
  sendVerification(email: string, verificationUrl: string): Promise<void>;
}

/**
 * Local development email provider.
 * In development, reset tokens are logged to console instead of sending email.
 * In production, configure SMTP or a transactional email provider.
 */
export class DevEmailService implements EmailService {
  async sendPasswordReset(email: string, resetUrl: string): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(`[DEV EMAIL] Password reset for ${email}`);
    // eslint-disable-next-line no-console
    console.log(`[DEV EMAIL] Reset URL: ${resetUrl}`);
  }

  async sendVerification(email: string, verificationUrl: string): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(`[DEV EMAIL] Verification for ${email}`);
    // eslint-disable-next-line no-console
    console.log(`[DEV EMAIL] Verification URL: ${verificationUrl}`);
  }
}

export const emailService: EmailService = new DevEmailService();
