import express, { Application, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config/index.js';
import { globalRateLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import { query } from './utils/db.js';
import { getMigrationSummary } from './utils/migrationRunner.js';
import categoryRoutes from './routes/categories.js';
import customerRoutes from './routes/customers.js';
import discountRoutes from './routes/discounts.js';
import cmsRoutes from './routes/cms.js';
import paymentSettingsRoutes from './routes/paymentSettings.js';
import storeSettingsRoutes from './routes/storeSettings.js';
import inquiryRoutes from './routes/inquiries.js';
import paymentRoutes from './routes/payments.js';
import uploadRoutes from './routes/uploads.js';
import { mediaObjectRouter } from './routes/productMedia.js';

// Test-only payment adapter — never mounted in production.
import testPaymentRoutes from './routes/testPayments.js';

export function createApp(): Application {
  const app = express();

  // Behind Vercel / reverse proxies, trust the first proxy hop so req.ip and
  // rate limiting use the real client address.
  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // CORS (same-origin requests do not require CORS; this covers configured origins)
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    })
  );

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Cookie parsing
  app.use(cookieParser());

  // Request logging (safe metadata only — no passwords, JWTs, or secrets)
  app.use(requestLogger);

  // Global rate limiting
  app.use(globalRateLimiter);

  // Health check (both root and under /api for Vercel rewrites)
  const healthHandler = async (_req: Request, res: Response) => {
    let dbStatus = 'unknown';
    let migrationStatus: any = null;

    // Read-only SELECT only — safe for Supabase transaction pooler (port 6543).
    // No advisory locks, no DDL, no migration execution here.
    try {
      await query('SELECT 1');
      dbStatus = 'connected';
    } catch {
      dbStatus = 'disconnected';
    }

    // Report a lock-free migration summary. Health checks must never take a
    // session advisory lock, because they can run on a transaction-mode pooler.
    if (dbStatus === 'connected') {
      try {
        const summary = await getMigrationSummary();
        migrationStatus = { applied: summary.applied, pending: summary.pending };
      } catch {
        migrationStatus = null;
      }
    }

    res.status(dbStatus === 'connected' ? 200 : 503).json({
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      database: dbStatus,
      migrations: migrationStatus,
    });
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  // Static file serving for uploaded product images (public)
  app.use('/uploads', express.static(config.uploadDir));

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/discounts', discountRoutes);
  app.use('/api/cms', cmsRoutes);
  app.use('/api/payment-settings', paymentSettingsRoutes);
  app.use('/api/store-settings', storeSettingsRoutes);
  app.use('/api/inquiries', inquiryRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/uploads', uploadRoutes);

  // Test-only payment adapter — mounted ONLY on a strict local test environment.
  // Guarded by config.isLocalTestEnvironment which requires ALL of:
  //   HOOD_TEST_ADAPTER_ENABLED=true, NODE_ENV !== production, no Vercel/CI
  //   indicators, and DATABASE_URL pointing to localhost.
  if (config.isLocalTestEnvironment) {
    app.use('/api/payments', testPaymentRoutes);
  }
  app.use('/api/media', mediaObjectRouter);

  // Error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export function startServer(app: Application): void {
  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(
      `Server running on port ${config.port} (${config.nodeEnv})`
    );
  });

  const shutdown = (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`Received ${signal}, shutting down gracefully`);
    server.close(() => {
      // eslint-disable-next-line no-console
      console.log('Server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Start the HTTP server only when this file is executed directly
// (e.g. `npm run server:dev` via tsx). Importing createApp from the Vercel
// serverless entry point or tests must not open a listening socket.
const isDirectRun =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() ===
    fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  startServer(createApp());
}

export { config };
