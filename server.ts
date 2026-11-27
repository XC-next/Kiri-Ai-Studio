import 'dotenv/config';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import express, { NextFunction, Request, RequestHandler, Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  AuthRequest,
  requireAdmin,
  requireAuth,
  signTelegramSessionToken,
  verifyTelegramInitData,
} from './src/server/auth.ts';
import { isKhqrWebhookConfigured, verifyKhqrWebhookSignature } from './src/server/khqr.ts';
import {
  deleteLocalVaultFile,
  readLocalVaultFile,
  readMediaAssetAsync,
  saveLocalVaultBuffer,
} from './src/server/mediaStore.ts';
import {
  adminCreateCredentialItem,
  adminReviewPaymentOrder,
  adminRevokeCredentialItem,
  adminSaveConfigSection,
  adminUpdateUserFields,
  appendChatTurn,
  assignGenerationProject,
  claimAdminAccess,
  createChatSession,
  createKhqrCheckoutOrder,
  createMediaVaultItem,
  createProjectItem,
  deleteChatSession,
  deleteGenerationItem,
  deleteMediaVaultItem,
  deleteProjectItem,
  getAdminDataset,
  getMediaVaultItemForUser,
  getPaymentOrderForUser,
  getPublicStudioConfig,
  getUserBootstrap,
  listChatMessagesForUser,
  listMediaVaultItems,
  markMediaVaultItemReady,
  recordApiLogOnly,
  recordGenerationItem,
  settleKhqrOrderWebhook,
  submitPaymentOrderItem,
  updateProfileExtras,
} from './src/server/studioStore.ts';
import {
  AiRouteError,
  normalizeGeminiError,
  runChatGeneration,
  runChatStream,
  runImageGeneration,
  runMusicGeneration,
  runTranslation,
  runVideoSuite,
  runVoiceGeneration,
} from './src/server/gemini.ts';
import {
  configureTelegramMiniAppWebhook,
  getTelegramBotStatus,
  handleTelegramWebhookUpdate,
  verifyWebhookSecretHeader,
} from './src/server/telegramBot.ts';

const require = createRequire(import.meta.url);
const swaggerUi = require('swagger-ui-express');
const apiRoutes = require('./API/src/routes/index.js');
const openapiSpec = require('./API/src/docs/openapi.js');
const apiCorsMiddleware = require('./API/src/config/cors.js');
const apiRateLimitMiddleware = require('./API/src/middleware/rateLimit.middleware.js');
const apiErrorHandler = require('./API/src/middleware/error.middleware.js').errorHandler;
const apiUserModel = require('./API/src/models/user.model.js');
const apiDatabase = require('./API/src/config/database.js') as {
  isDatabaseReady: () => Promise<boolean>;
  getCachedDatabaseReady: () => boolean;
};
const apiStorage = require('./API/src/config/storage.js') as {
  configured: boolean;
  buildObjectKey: (userId: string, fileId: string, fileName: string) => string;
  createUploadUrl: (params: { objectKey: string; contentType: string }) => Promise<string>;
  headObject: (objectKey: string) => Promise<{ ContentLength?: number; ETag?: string }>;
  createDownloadUrl: (params: {
    objectKey: string;
    fileName: string;
    contentType: string;
    inline?: boolean;
  }) => Promise<string>;
  deleteObject: (objectKey: string) => Promise<void>;
};
const { env: apiEnv } = require('./API/src/config/environment.js') as {
  env: {
    storageBucket: string;
    storageEndpoint?: string;
    maxFileSizeBytes: number;
    allowedFileMimeTypes: string[];
    storageUploadExpiresSeconds: number;
    storageDownloadExpiresSeconds: number;
  };
};

const PORT = Number(process.env.PORT) || 3000;
const VAULT_STREAM_SECRET =
  process.env.JWT_SECRET || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function signVaultStreamToken(fileId: string, ttlSeconds = 600): string {
  const payload = Buffer.from(
    JSON.stringify({ fid: fileId, exp: Math.floor(Date.now() / 1000) + ttlSeconds })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', VAULT_STREAM_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyVaultStreamToken(token: string, expectedFileId: string): boolean {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', VAULT_STREAM_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      fid?: string;
      exp?: number;
    };
    return (
      decoded.fid === expectedFileId &&
      typeof decoded.exp === 'number' &&
      decoded.exp >= Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

function sendBufferWithRange(
  req: Request,
  res: Response,
  buffer: Buffer,
  mimeType: string,
  filename: string,
  asAttachment = false
) {
  const total = buffer.length;
  res.setHeader('Content-Type', mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=600');
  if (asAttachment) {
    const safeName = filename.replace(/["\r\n]/g, '');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  }

  const rangeHeader = req.headers.range;
  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    const start = startStr ? Number.parseInt(startStr, 10) : 0;
    const end = endStr ? Math.min(total - 1, Number.parseInt(endStr, 10)) : total - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    const chunk = buffer.subarray(start, end + 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', chunk.length);
    res.send(chunk);
    return;
  }

  res.setHeader('Content-Length', total);
  res.send(buffer);
}

const asyncRoute = (
  handler: (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>
): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as AuthRequest, res, next)).catch(next);
  };
};

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '25mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'kiri-ai-studio',
      authMode: 'custom-modular-api',
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      hasTelegramBotToken: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
      databaseMode: apiDatabase.getCachedDatabaseReady() ? 'postgres' : 'memory-fallback',
      r2StorageConfigured: apiStorage.configured,
      khqrWebhookConfigured: isKhqrWebhookConfigured(),
    });
  });

  // Uploaded Custom Modular REST API (/API) & Swagger OpenAPI Docs
  app.get('/api/docs.json', (_req, res) => res.json(openapiSpec));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapiSpec, { customSiteTitle: 'Kiri AI Studio — Modular REST API Docs' })
  );
  app.use('/api/v1', apiCorsMiddleware, apiRateLimitMiddleware, apiRoutes, apiErrorHandler);

  // Studio Workspace REST API (authenticated via Custom API JWT)
  app.get('/api/studio/config', asyncRoute(async (_req, res) => {
    const config = await getPublicStudioConfig();
    res.json({ config });
  }));

  app.get('/api/studio/bootstrap', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const apiUser = await apiUserModel.findById(req.authUser.uid);
    if (!apiUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const data = await getUserBootstrap(apiUser);
    res.json(data);
  }));

  app.patch('/api/studio/profile', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const updated = await updateProfileExtras(req.authUser.uid, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ profile: updated });
  }));

  app.post('/api/studio/projects', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const { title, description, category } = req.body || {};
    if (!title || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Project title is required.' });
      return;
    }
    const project = await createProjectItem(req.authUser.uid, {
      title,
      description,
      category: category || 'general',
    });
    res.status(201).json({ project });
  }));

  app.delete('/api/studio/projects/:id', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const ok = await deleteProjectItem(
      req.authUser.uid,
      req.authUser.role === 'admin',
      req.params.id
    );
    if (!ok) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ ok: true });
  }));

  app.post('/api/studio/chats', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const { title, model, mode } = req.body || {};
    const chat = await createChatSession(req.authUser.uid, {
      title: String(title || 'New Conversation'),
      model: String(model || 'gemini-4-hydrogen'),
      mode: mode === 'code' || mode === 'document' || mode === 'khmer' ? mode : 'assistant',
    });
    res.status(201).json({ chat });
  }));

  app.delete('/api/studio/chats/:id', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const ok = await deleteChatSession(req.authUser.uid, req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }
    res.json({ ok: true });
  }));

  app.get('/api/studio/chats/:id/messages', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const messages = await listChatMessagesForUser(req.authUser.uid, req.params.id);
    if (!messages) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }
    res.json({ messages });
  }));

  app.post('/api/studio/chats/:id/turns', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const result = await appendChatTurn(req.authUser.uid, req.params.id, req.body || {});
    if (!result) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }
    res.json(result);
  }));

  app.post('/api/studio/generations', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const result = await recordGenerationItem(req.authUser.uid, req.body || {});
    res.status(201).json(result);
  }));

  app.delete('/api/studio/generations/:id', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const ok = await deleteGenerationItem(
      req.authUser.uid,
      req.authUser.role === 'admin',
      req.params.id
    );
    if (!ok) {
      res.status(404).json({ error: 'Generation not found.' });
      return;
    }
    res.json({ ok: true });
  }));

  app.patch('/api/studio/generations/:id/project', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const ok = await assignGenerationProject(
      req.authUser.uid,
      req.params.id,
      String(req.body?.projectId || '')
    );
    if (!ok) {
      res.status(404).json({ error: 'Generation not found.' });
      return;
    }
    res.json({ ok: true });
  }));

  app.post('/api/studio/logs', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const log = await recordApiLogOnly(req.authUser.uid, req.body || {});
    res.status(201).json({ log });
  }));

  app.post('/api/studio/payments', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    try {
      const order = await submitPaymentOrderItem(
        req.authUser.uid,
        req.authUser.email,
        req.body || {}
      );
      res.status(201).json({ order });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid payment order.' });
    }
  }));

  // Phase 4: Automated Bakong / ABA KHQR Checkout + Webhook Settlement
  app.post('/api/studio/payments/khqr/checkout', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    try {
      const planId = req.body?.planId;
      const order = await createKhqrCheckoutOrder(req.authUser.uid, req.authUser.email, planId);
      res.status(201).json({
        order,
        khqrWebhookConfigured: isKhqrWebhookConfigured(),
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to generate KHQR.' });
    }
  }));

  app.get('/api/studio/payments/:id/status', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const result = await getPaymentOrderForUser(
      req.authUser.uid,
      req.authUser.role === 'admin',
      req.params.id
    );
    if (!result) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    res.json(result);
  }));

  app.post('/api/webhooks/khqr', asyncRoute(async (req, res) => {
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
    const signatureHeader = req.headers['x-khqr-signature'];
    const timestampHeader = req.headers['x-khqr-timestamp'];
    const sigCheck = verifyKhqrWebhookSignature({
      rawBody,
      signatureHeader: Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader,
      timestampHeader: Array.isArray(timestampHeader) ? timestampHeader[0] : timestampHeader,
    });
    if (!sigCheck.ok) {
      res.status(sigCheck.statusCode).json({ ok: false, error: sigCheck.error });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const settlement = await settleKhqrOrderWebhook({
      orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
      referenceCode: typeof body.referenceCode === 'string' ? body.referenceCode : undefined,
      khqrMd5: typeof body.khqrMd5 === 'string' ? body.khqrMd5 : (typeof body.md5 === 'string' ? body.md5 : undefined),
      transactionId:
        typeof body.transactionId === 'string'
          ? body.transactionId
          : typeof body.txId === 'string'
          ? body.txId
          : undefined,
      amountUsd: typeof body.amountUsd === 'number' ? body.amountUsd : (typeof body.amount === 'number' ? body.amount : undefined),
      amountKhr: typeof body.amountKhr === 'number' ? body.amountKhr : undefined,
      currency: typeof body.currency === 'string' ? body.currency : 'USD',
      status: typeof body.status === 'string' ? body.status : 'PAID',
      paidAt: typeof body.paidAt === 'string' ? body.paidAt : undefined,
      source: 'khqr_webhook',
    });

    if (!settlement.ok) {
      res.status(settlement.statusCode).json({ ok: false, error: settlement.error });
      return;
    }

    res.json({
      ok: true,
      idempotent: Boolean(settlement.idempotent),
      order: settlement.order,
    });
  }));

  app.post('/api/studio/admin/payments/:id/simulate-khqr', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const settlement = await settleKhqrOrderWebhook({
      orderId: req.params.id,
      transactionId: `khqr_admin_test_${req.params.id}_${Date.now()}`,
      status: 'PAID',
      source: 'admin_test_webhook',
    });
    if (!settlement.ok) {
      res.status(settlement.statusCode).json({ error: settlement.error || 'Simulation failed.' });
      return;
    }
    res.json({ ok: true, idempotent: Boolean(settlement.idempotent), order: settlement.order });
  }));

  // Phase 4: Cloudflare R2 / S3 Cloud Media Vault for Large Video & Audio Files
  app.get('/api/studio/storage/status', requireAuth, (_req, res) => {
    let endpointHost: string | null = null;
    if (apiEnv.storageEndpoint) {
      try {
        endpointHost = new URL(apiEnv.storageEndpoint).host;
      } catch {
        endpointHost = null;
      }
    }
    res.json({
      r2Configured: apiStorage.configured,
      backend: apiStorage.configured ? 'r2' : 'local-fallback',
      bucket: apiStorage.configured ? apiEnv.storageBucket : null,
      endpointHost,
      maxFileSizeBytes: apiStorage.configured ? apiEnv.maxFileSizeBytes : 50 * 1024 * 1024,
      allowedMimeTypes: apiEnv.allowedFileMimeTypes.filter(
        (m) => m.startsWith('video/') || m.startsWith('audio/') || m.startsWith('image/')
      ),
      khqrWebhookConfigured: isKhqrWebhookConfigured(),
    });
  });

  app.get('/api/studio/storage/files', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const files = await listMediaVaultItems(req.authUser.uid);
    res.json({ files });
  }));

  app.post('/api/studio/storage/upload-url', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const { fileName, contentType, sizeBytes } = req.body || {};
    if (!fileName || typeof fileName !== 'string' || !fileName.trim()) {
      res.status(400).json({ error: 'File name is required.' });
      return;
    }
    const cleanContentType = String(contentType || '').split(';')[0].trim().toLowerCase();
    const isMediaMime =
      cleanContentType.startsWith('video/') ||
      cleanContentType.startsWith('audio/') ||
      cleanContentType.startsWith('image/');
    if (!isMediaMime || !apiEnv.allowedFileMimeTypes.includes(cleanContentType)) {
      res.status(400).json({ error: 'Unsupported media file type. Upload video, audio, or image files.' });
      return;
    }

    const numericSize = Number(sizeBytes);
    const maxLimit = apiStorage.configured ? apiEnv.maxFileSizeBytes : 50 * 1024 * 1024;
    if (!Number.isFinite(numericSize) || numericSize <= 0 || numericSize > maxLimit) {
      res.status(400).json({
        error: `File size must be between 1 byte and ${Math.round(maxLimit / (1024 * 1024))} MB.`,
      });
      return;
    }

    const fileId = crypto.randomUUID();
    const cleanName = path.basename(fileName.trim()).slice(0, 200);
    if (apiStorage.configured) {
      const objectKey = apiStorage.buildObjectKey(req.authUser.uid, fileId, cleanName);
      const file = await createMediaVaultItem(req.authUser.uid, {
        id: fileId,
        fileName: cleanName,
        contentType: cleanContentType,
        sizeBytes: numericSize,
        storageBackend: 'r2',
        objectKey,
      });
      const uploadUrl = await apiStorage.createUploadUrl({
        objectKey,
        contentType: cleanContentType,
      });
      res.status(201).json({
        mode: 'r2-presigned',
        file,
        uploadUrl,
        expiresIn: apiEnv.storageUploadExpiresSeconds,
        requiredHeaders: { 'Content-Type': cleanContentType },
      });
      return;
    }

    const ext = path.extname(cleanName).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    const localKey = `${fileId}${ext}`;
    const file = await createMediaVaultItem(req.authUser.uid, {
      id: fileId,
      fileName: cleanName,
      contentType: cleanContentType,
      sizeBytes: numericSize,
      storageBackend: 'local',
      objectKey: localKey,
    });
    res.status(201).json({
      mode: 'local-fallback',
      file,
      uploadUrl: `/api/studio/storage/local-upload/${fileId}`,
      requiredHeaders: { 'Content-Type': cleanContentType },
    });
  }));

  app.put(
    '/api/studio/storage/local-upload/:id',
    requireAuth,
    express.raw({ type: '*/*', limit: '55mb' }),
    asyncRoute(async (req: AuthRequest, res) => {
      if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
        res.status(403).json({ error: 'Custom API account sign-in required.' });
        return;
      }
      const item = await getMediaVaultItemForUser(req.authUser.uid, req.params.id);
      if (!item || item.storageBackend !== 'local' || item.status !== 'pending') {
        res.status(404).json({ error: 'Pending upload record not found.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0 || req.body.length > 50 * 1024 * 1024) {
        res.status(400).json({ error: 'Upload payload must be between 1 byte and 50 MB.' });
        return;
      }
      const ext = path.extname(item.objectKey) || '.bin';
      const savedName = saveLocalVaultBuffer(item.id, ext, req.body);
      const token = signVaultStreamToken(item.id);
      const ready = await markMediaVaultItemReady(req.authUser.uid, item.id, {
        sizeBytes: req.body.length,
        etag: crypto.createHash('md5').update(req.body).digest('hex'),
        playbackUrl: `/api/studio/storage/${item.id}/stream?pt=${encodeURIComponent(token)}`,
      });
      res.json({ ok: true, storageKey: savedName, file: ready });
    })
  );

  app.post('/api/studio/storage/:id/complete', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const item = await getMediaVaultItemForUser(req.authUser.uid, req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Media vault file not found.' });
      return;
    }
    if (item.storageBackend === 'r2') {
      if (!apiStorage.configured) {
        res.status(503).json({ error: 'R2 storage is not configured.' });
        return;
      }
      const head = await apiStorage.headObject(item.objectKey);
      const actualSize = Number(head.ContentLength || 0);
      if (!actualSize || actualSize > apiEnv.maxFileSizeBytes) {
        res.status(400).json({ error: 'Uploaded object size validation failed.' });
        return;
      }
      const playbackUrl = await apiStorage.createDownloadUrl({
        objectKey: item.objectKey,
        fileName: item.fileName,
        contentType: item.contentType,
        inline: true,
      });
      const updated = await markMediaVaultItemReady(req.authUser.uid, item.id, {
        sizeBytes: actualSize,
        etag: head.ETag ? head.ETag.replace(/^"|"$/g, '') : undefined,
        playbackUrl,
      });
      res.json({ file: updated });
      return;
    }

    const buf = readLocalVaultFile(item.objectKey);
    if (!buf) {
      res.status(409).json({ error: 'Uploaded file is not present in local storage yet.' });
      return;
    }
    const token = signVaultStreamToken(item.id);
    const updated = await markMediaVaultItemReady(req.authUser.uid, item.id, {
      sizeBytes: buf.length,
      playbackUrl: `/api/studio/storage/${item.id}/stream?pt=${encodeURIComponent(token)}`,
    });
    res.json({ file: updated });
  }));

  app.get('/api/studio/storage/:id/url', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const item = await getMediaVaultItemForUser(
      req.authUser.uid,
      req.params.id,
      req.authUser.role === 'admin'
    );
    if (!item || item.status !== 'ready') {
      res.status(404).json({ error: 'Ready media file not found.' });
      return;
    }
    const asDownload = req.query.download === '1';
    if (item.storageBackend === 'r2') {
      const url = await apiStorage.createDownloadUrl({
        objectKey: item.objectKey,
        fileName: item.fileName,
        contentType: item.contentType,
        inline: !asDownload,
      });
      res.json({ url, expiresIn: apiEnv.storageDownloadExpiresSeconds });
      return;
    }
    const token = signVaultStreamToken(item.id);
    const url = `/api/studio/storage/${item.id}/stream?pt=${encodeURIComponent(token)}${asDownload ? '&download=1' : ''}`;
    res.json({ url, expiresIn: 600 });
  }));

  app.get('/api/studio/storage/:id/stream', asyncRoute(async (req, res) => {
    const token = typeof req.query.pt === 'string' ? req.query.pt : '';
    if (!verifyVaultStreamToken(token, req.params.id)) {
      res.status(401).json({ error: 'Invalid or expired media playback token.' });
      return;
    }
    const item = await getMediaVaultItemForUser('', req.params.id, true);
    if (!item || item.status !== 'ready' || item.storageBackend !== 'local') {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    const buffer = readLocalVaultFile(item.objectKey);
    if (!buffer) {
      res.status(404).json({ error: 'Media file missing from disk.' });
      return;
    }
    sendBufferWithRange(req, res, buffer, item.contentType, item.fileName, req.query.download === '1');
  }));

  app.delete('/api/studio/storage/:id', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const removed = await deleteMediaVaultItem(
      req.authUser.uid,
      req.params.id,
      req.authUser.role === 'admin'
    );
    if (!removed) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    if (removed.storageBackend === 'r2' && apiStorage.configured) {
      await apiStorage.deleteObject(removed.objectKey).catch(() => {});
    } else if (removed.storageBackend === 'local') {
      deleteLocalVaultFile(removed.objectKey);
    }
    res.json({ ok: true });
  }));

  app.post('/api/studio/admin/claim', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
    if (!req.authUser || req.authUser.authMethod !== 'custom_api') {
      res.status(403).json({ error: 'Custom API account sign-in required.' });
      return;
    }
    const result = await claimAdminAccess(
      req.authUser.uid,
      String(req.body?.passcode || '')
    );
    if (!result.ok) {
      res.status(403).json({ error: result.error || 'Admin claim denied.' });
      return;
    }
    res.json({ ok: true });
  }));

  app.get('/api/studio/admin/overview', requireAuth, requireAdmin, asyncRoute(async (_req, res) => {
    const data = await getAdminDataset();
    res.json(data);
  }));

  app.patch('/api/studio/admin/users/:uid', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const updated = await adminUpdateUserFields(req.params.uid, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  }));

  app.post('/api/studio/admin/payments/:id/review', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    const order = await adminReviewPaymentOrder(req.params.id, decision);
    if (!order) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    res.json({ order });
  }));

  app.put('/api/studio/admin/config/:id', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const id = req.params.id;
    if (id !== 'models' && id !== 'providers' && id !== 'plans' && id !== 'settings') {
      res.status(400).json({ error: 'Invalid config section.' });
      return;
    }
    const config = await adminSaveConfigSection(id, req.body || {});
    res.json({ config });
  }));

  app.post('/api/studio/admin/credentials', requireAuth, requireAdmin, asyncRoute(async (req: AuthRequest, res) => {
    const cred = await adminCreateCredentialItem(req.authUser!.uid, req.body || {});
    res.status(201).json({ credential: cred });
  }));

  app.post('/api/studio/admin/credentials/:id/revoke', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const ok = await adminRevokeCredentialItem(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Credential not found.' });
      return;
    }
    res.json({ ok: true });
  }));

  // Telegram Mini App HMAC-SHA256 initData Verification
  app.post('/api/auth/telegram', (req, res) => {
    try {
      const { initData } = req.body as { initData?: string };
      if (!initData || typeof initData !== 'string') {
        res.status(400).json({ error: 'Missing Telegram initData payload.' });
        return;
      }

      const verifiedUser = verifyTelegramInitData(initData);
      const token = signTelegramSessionToken(verifiedUser);
      res.json({
        token,
        user: {
          uid: `tg_${verifiedUser.id}`,
          telegramId: verifiedUser.id,
          username: verifiedUser.username || '',
          displayName: [verifiedUser.firstName, verifiedUser.lastName]
            .filter(Boolean)
            .join(' '),
          photoUrl: verifiedUser.photoUrl || '',
          languageCode: verifiedUser.languageCode || 'km',
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Telegram authentication failed.';
      res.status(401).json({ error: message });
    }
  });

  // Confined generated media download & playback route (supports HTTP Range + R2 fallback)
  app.get('/api/media/:mediaId', asyncRoute(async (req, res) => {
    const asset = await readMediaAssetAsync(req.params.mediaId);
    if (!asset) {
      res.status(404).json({ error: 'Media asset not found or expired.' });
      return;
    }
    sendBufferWithRange(
      req,
      res,
      asset.buffer,
      asset.mimeType,
      asset.filename,
      req.query.download === '1'
    );
  }));

  // 1. AI Chat Endpoint
  app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    try {
      const { model, mode, message, history, documentText, attachmentBase64, attachmentMimeType } =
        req.body || {};
      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }
      const result = await runChatGeneration({
        model,
        mode,
        message: message.trim().slice(0, 12000),
        history: Array.isArray(history) ? history : [],
        documentText: typeof documentText === 'string' ? documentText : undefined,
        attachmentBase64: typeof attachmentBase64 === 'string' ? attachmentBase64 : undefined,
        attachmentMimeType: typeof attachmentMimeType === 'string' ? attachmentMimeType : undefined,
      });
      res.json({
        ...result,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      res.status(err.statusCode).json({ error: err.message, latencyMs: Date.now() - startedAt });
    }
  });

  // 1b. AI Chat SSE Streaming Endpoint
  app.post('/api/ai/chat/stream', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    const { model, mode, message, history, documentText, attachmentBase64, attachmentMimeType } =
      req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const result = await runChatStream(
        {
          model,
          mode,
          message: message.trim().slice(0, 12000),
          history: Array.isArray(history) ? history : [],
          documentText: typeof documentText === 'string' ? documentText : undefined,
          attachmentBase64: typeof attachmentBase64 === 'string' ? attachmentBase64 : undefined,
          attachmentMimeType: typeof attachmentMimeType === 'string' ? attachmentMimeType : undefined,
        },
        (chunkText) => {
          writeEvent({ type: 'chunk', text: chunkText });
        }
      );

      writeEvent({
        type: 'done',
        model: result.model,
        text: result.text,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      writeEvent({
        type: 'error',
        statusCode: err.statusCode,
        error: err.message,
        latencyMs: Date.now() - startedAt,
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });


  // 2. AI Image Endpoint
  app.post('/api/ai/image', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    try {
      const { model, prompt, style, aspectRatio, imageSize, referenceImageBase64, referenceImageMimeType } =
        req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Image prompt is required.' });
        return;
      }
      const result = await runImageGeneration({
        model,
        prompt: prompt.trim().slice(0, 4000),
        style: typeof style === 'string' ? style : undefined,
        aspectRatio,
        imageSize,
        referenceImageBase64,
        referenceImageMimeType,
      });
      res.json({
        ...result,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      res.status(err.statusCode).json({ error: err.message, latencyMs: Date.now() - startedAt });
    }
  });

  // 3. AI Voice & 4. Text-to-Speech Endpoint
  app.post('/api/ai/voice', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    try {
      const { mode, text, secondaryText, voiceName, secondaryVoiceName, style, language } =
        req.body || {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Script or text is required.' });
        return;
      }
      const result = await runVoiceGeneration({
        mode: mode === 'dual' ? 'dual' : 'single',
        text: text.trim().slice(0, 6000),
        secondaryText: typeof secondaryText === 'string' ? secondaryText.slice(0, 4000) : undefined,
        voiceName,
        secondaryVoiceName,
        style,
        language,
      });
      res.json({
        ...result,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      res.status(err.statusCode).json({ error: err.message, latencyMs: Date.now() - startedAt });
    }
  });

  // 5. AI Translation Endpoint
  app.post('/api/ai/translate', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    try {
      const { sourceLang, targetLang, mode, content } = req.body || {};
      if (!content || typeof content !== 'string' || !content.trim()) {
        res.status(400).json({ error: 'Text or document content is required.' });
        return;
      }
      const result = await runTranslation({
        sourceLang: String(sourceLang || 'Khmer'),
        targetLang: String(targetLang || 'English'),
        mode: mode === 'document' || mode === 'subtitle' ? mode : 'text',
        content: content.trim().slice(0, 18000),
      });
      res.json({
        ...result,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      res.status(err.statusCode).json({ error: err.message, latencyMs: Date.now() - startedAt });
    }
  });

  // 6. AI Video Suite Endpoint
  app.post('/api/ai/video', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    try {
      const {
        action,
        prompt,
        aspectRatio,
        duration,
        resolution,
        platform,
        language,
        imageBase64,
        imageMimeType,
        audioBase64,
        audioMimeType,
      } = req.body || {};
      if (!prompt && !audioBase64) {
        throw new AiRouteError(400, 'Prompt or media input is required.');
      }
      const allowedVideoActions = new Set([
        'text_to_video',
        'image_to_video',
        'script',
        'subtitles',
        'summary',
        'translate_video',
      ]);
      const resolvedAction = allowedVideoActions.has(String(action || ''))
        ? (action as 'text_to_video' | 'image_to_video' | 'script' | 'subtitles' | 'summary' | 'translate_video')
        : 'script';

      const result = await runVideoSuite({
        action: resolvedAction,
        prompt: String(prompt || '').trim().slice(0, 12000),
        aspectRatio,
        duration,
        resolution,
        platform,
        language,
        imageBase64,
        imageMimeType,
        audioBase64,
        audioMimeType,
      });
      res.json({
        ...result,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      res.status(err.statusCode).json({ error: err.message, latencyMs: Date.now() - startedAt });
    }
  });

  // 7. AI Music Clip Endpoint (Lyria 30s)
  app.post('/api/ai/music', requireAuth, async (req: AuthRequest, res) => {
    const startedAt = Date.now();
    try {
      const { prompt, mood } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Music prompt is required.' });
        return;
      }
      const result = await runMusicGeneration({
        prompt: prompt.trim().slice(0, 2000),
        mood: typeof mood === 'string' ? mood.slice(0, 200) : undefined,
      });
      res.json({
        ...result,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const err = normalizeGeminiError(error);
      res.status(err.statusCode).json({ error: err.message, latencyMs: Date.now() - startedAt });
    }
  });

  // 8. Telegram Bot Status, Admin Webhook Setup & Verified Webhook Receiver
  app.get('/api/telegram/status', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const status = await getTelegramBotStatus();
      res.json(status);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to check Telegram bot status.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/telegram/configure', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
    try {
      const status = await configureTelegramMiniAppWebhook();
      res.json(status);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to configure Telegram webhook.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/telegram/webhook', async (req, res) => {
    const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
    const tokenValue = Array.isArray(secretHeader) ? secretHeader[0] : secretHeader;
    if (!verifyWebhookSecretHeader(tokenValue)) {
      res.status(401).json({ error: 'Invalid Telegram webhook secret.' });
      return;
    }

    try {
      await handleTelegramWebhookUpdate(req.body || {});
      res.json({ ok: true });
    } catch (error) {
      console.error('Telegram webhook processing error:', error);
      res.status(200).json({ ok: true });
    }
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    console.error('[api] Unhandled route error:', message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kiri AI Studio server running on http://0.0.0.0:${PORT}`);
    apiDatabase.isDatabaseReady().catch(() => false);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
