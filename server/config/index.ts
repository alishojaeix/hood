import dotenv from 'dotenv';

dotenv.config();

interface EnvValidation {
  valid: boolean;
  missing: string[];
}

function validateEnv(): EnvValidation {
  const required = ['DATABASE_URL', 'SESSION_SECRET'];
  const missing = required.filter((key) => !process.env[key]);
  return { valid: missing.length === 0, missing };
}

const envValidation = validateEnv();

if (!envValidation.valid) {
  throw new Error(
    `Missing required environment variables: ${envValidation.missing.join(
      ', '
    )}. Check .env or server/.env.example for required values.`
  );
}

const isProduction = process.env.NODE_ENV === 'production';
const vercelUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : '';
const isServerless = Boolean(process.env.VERCEL);

export const config = {
  port: Number(process.env.PORT) || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL!,
  sessionSecret: process.env.SESSION_SECRET!,
  sessionMaxAge: Number(process.env.SESSION_MAX_AGE_MS) || 24 * 60 * 60 * 1000,
  bcryptCost: Number(process.env.BCRYPT_COST) || 12,
  frontendUrl:
    process.env.FRONTEND_URL ||
    vercelUrl ||
    (isProduction ? '' : 'http://localhost:3000'),
  uploadMaxSize: Number(process.env.UPLOAD_MAX_SIZE_MB) || 5,
  uploadDir:
    process.env.UPLOAD_DIR ||
    (isServerless ? '/tmp/hood-uploads' : './server/uploads'),
  corsOrigin:
    process.env.CORS_ORIGIN ||
    (isProduction ? vercelUrl || false : 'http://localhost:3000'),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 100,
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  isProduction,
  isServerless,
};

export type Config = typeof config;
export { envValidation };
