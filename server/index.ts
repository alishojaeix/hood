import express, { Application } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { globalRateLimiter } from './middleware/rateLimiter';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import productRoutes from './routes/products';
import orderRoutes from './routes/orders';
import { query } from './utils/db';
import { getMigrationStatus } from './utils/migrationRunner';
import categoryRoutes from './routes/categories';
import customerRoutes from './routes/customers';
import discountRoutes from './routes/discounts';
import cmsRoutes from './routes/cms';
import paymentSettingsRoutes from './routes/paymentSettings';
import storeSettingsRoutes from './routes/storeSettings';
import inquiryRoutes from './routes/inquiries';
import paymentRoutes from './routes/payments';
import uploadRoutes from './routes/uploads';

export function createApp(): Application {
  const app = express();

  // Security headers
  app.use(helmet());

  // CORS
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Cookie parsing
  app.use(cookieParser());

  // Global rate limiting
  app.use(globalRateLimiter);

  // Health check
  app.get('/health', async (_req, res) => {
    let dbStatus = 'unknown';
    let migrationStatus: any = null;

    try {
      await query('SELECT 1');
      dbStatus = 'connected';
    } catch {
      dbStatus = 'disconnected';
    }

    try {
      migrationStatus = await getMigrationStatus();
    } catch {
      migrationStatus = null;
    }

    res.json({
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      database: dbStatus,
      migrations: migrationStatus,
    });
  });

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

export { config };
