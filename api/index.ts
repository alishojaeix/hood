/**
 * Vercel Serverless Entry Point for HOOD Backend
 *
 * Exports the Express app as a serverless handler for Vercel.
 * Local development uses server/index.ts (with app.listen()).
 * Production on Vercel uses this entry point.
 */

import { createApp } from '../server/index.js';

const app = createApp();

// Export the Express app as a serverless handler
export default app;

// Also export as named import for compatibility
export { app };

// Note: File uploads (multer.diskStorage) write to local disk,
// which is ephemeral on Vercel serverless. For production, configure
// Supabase Storage for receipts and product images instead.
// See docs/HOOD_FILE_STORAGE.md for production file storage setup.
