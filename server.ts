import 'dotenv/config';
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
import { readMediaAsset } from './src/server/mediaStore.ts';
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
  createProjectItem,
  deleteChatSession,
  deleteGenerationItem,
  deleteProjectItem,
  getAdminDataset,
  getPublicStudioConfig,
  getUserBootstrap,
  listChatMessagesForUser,
  recordApiLogOnly,
  recordGenerationItem,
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

const PORT = Number(process.env.PORT) || 3000;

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
  app.use(express.json({ limit: '25mb' }));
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
    const order = await submitPaymentOrderItem(
      req.authUser.uid,
      req.authUser.email,
      req.body || {}
    );
    res.status(201).json({ order });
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

  // Confined generated media download & playback route
  app.get('/api/media/:mediaId', (req, res) => {
    const asset = readMediaAsset(req.params.mediaId);
    if (!asset) {
      res.status(404).json({ error: 'Media asset not found or expired.' });
      return;
    }
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${asset.filename}"`);
    }
    res.send(asset.buffer);
  });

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
