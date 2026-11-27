const crypto = require('node:crypto');
const dotenv = require('dotenv');

dotenv.config();

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');

const toNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBoolean = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return value === 'true' || value === '1';
};

const defaultAllowedFileMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/ogg',
  'audio/webm',
  'audio/aac',
  'audio/flac',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'application/zip',
  'application/octet-stream',
];

const allowedFileMimeTypes = process.env.ALLOWED_FILE_MIME_TYPES
  ? process.env.ALLOWED_FILE_MIME_TYPES.split(',').map((type) => type.trim()).filter(Boolean)
  : defaultAllowedFileMimeTypes;

const r2AccountId = (process.env.R2_ACCOUNT_ID || '').trim();
const resolvedS3Endpoint =
  process.env.S3_ENDPOINT ||
  (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : undefined);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toNumber(process.env.PORT, 3000),
  jwtSecret: process.env.JWT_SECRET || EPHEMERAL_JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  corsOrigin: process.env.CORS_ORIGIN || process.env.APP_URL || 'http://localhost:3000',
  rateLimitWindowMs: toNumber(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  rateLimitMax: toNumber(process.env.RATE_LIMIT_MAX, 100),
  databaseUrl: process.env.DATABASE_URL || '',
  dbPoolMax: toNumber(process.env.DB_POOL_MAX, 10),
  dbIdleTimeoutMs: toNumber(process.env.DB_IDLE_TIMEOUT_MS, 30 * 1000),
  dbConnectionTimeoutMs: toNumber(process.env.DB_CONNECTION_TIMEOUT_MS, 5 * 1000),
  dbSsl: toBoolean(process.env.DB_SSL),
  r2AccountId,
  r2PublicUrl: (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, ''),
  storageBucket: process.env.R2_BUCKET || process.env.S3_BUCKET || '',
  storageRegion: process.env.S3_REGION || (r2AccountId ? 'auto' : process.env.AWS_REGION || ''),
  storageEndpoint: resolvedS3Endpoint,
  storageAccessKeyId: process.env.R2_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '',
  storageSecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || '',
  storageForcePathStyle: toBoolean(process.env.S3_FORCE_PATH_STYLE),
  storageUploadExpiresSeconds: toNumber(process.env.STORAGE_UPLOAD_EXPIRES_SECONDS, 15 * 60),
  storageDownloadExpiresSeconds: toNumber(process.env.STORAGE_DOWNLOAD_EXPIRES_SECONDS, 10 * 60),
  maxFileSizeBytes: toNumber(process.env.MAX_FILE_SIZE_BYTES, 500 * 1024 * 1024),
  allowedFileMimeTypes,
};

module.exports = { env };
