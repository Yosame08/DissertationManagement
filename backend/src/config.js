import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');

export const port = Number(process.env.PORT || 3000);
export const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
export const isProduction = process.env.NODE_ENV === 'production';
export const uploadDir = path.resolve(
  process.env.UPLOAD_DIR || path.join(backendRoot, 'uploads/reports'),
);
export const sessionCookieName = 'dms_session';
export const sessionLifetimeMs = 8 * 60 * 60 * 1000;
export const maxReportFileSizeBytes = 10 * 1024 * 1024;
export const seedAdminUsername = process.env.SEED_ADMIN_USERNAME || 'admin';
export const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD || 'admin123456';

export const allowedReportMimeTypes = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export const allowedReportExtensions = new Set(['.pdf', '.doc', '.docx']);
