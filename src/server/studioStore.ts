import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import {
  DEFAULT_MODELS,
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PROVIDERS,
  SAMPLE_MEDIA_ASSETS,
} from '../lib/studioDefaults';
import {
  AdminCredential,
  ApiLogRecord,
  ChatMessage,
  ChatSession,
  GenerationRecord,
  Language,
  MediaVaultFile,
  PaymentOrder,
  PersonaType,
  PlanType,
  ProjectItem,
  StudioModelConfig,
  StudioPlanConfig,
  StudioPlatformSettings,
  StudioProviderConfig,
  UserProfile,
} from '../types/studio';
import { buildKhqrPayload, renderKhqrSvg, resolveOrderPackage } from './khqr';

const require = createRequire(import.meta.url);
const apiDb = require('../../API/src/config/database.js') as {
  pool: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> } | null;
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
  isDatabaseReady: () => Promise<boolean>;
};
const apiUserModel = require('../../API/src/models/user.model.js') as {
  findAll: () => Promise<Array<{ id: string; name: string; email: string; bio: string; role: 'user' | 'admin'; createdAt: unknown; updatedAt: unknown }>>;
  findById: (id: string) => Promise<{ id: string; name: string; email: string; bio: string; role: 'user' | 'admin'; createdAt: unknown; updatedAt: unknown } | null>;
  updateRole: (id: string, role: 'user' | 'admin') => Promise<{ id: string; name: string; email: string; bio: string; role: 'user' | 'admin' } | null>;
};

interface StudioStateData {
  profiles: Record<string, Omit<UserProfile, 'uid' | 'email' | 'displayName' | 'role' | 'bio'>>;
  projects: ProjectItem[];
  chats: ChatSession[];
  chatMessages: Record<string, ChatMessage[]>;
  generations: GenerationRecord[];
  apiLogs: ApiLogRecord[];
  payments: PaymentOrder[];
  vaultFiles: MediaVaultFile[];
  processedWebhookTxs: string[];
  credentials: AdminCredential[];
  config: {
    models: StudioModelConfig[];
    providers: StudioProviderConfig[];
    plans: StudioPlanConfig[];
    settings: StudioPlatformSettings;
  };
  adminClaimHash: string | null;
}

const state: StudioStateData = {
  profiles: {},
  projects: [],
  chats: [],
  chatMessages: {},
  generations: [],
  apiLogs: [],
  payments: [],
  vaultFiles: [],
  processedWebhookTxs: [],
  credentials: [],
  config: {
    models: [...DEFAULT_MODELS],
    providers: [...DEFAULT_PROVIDERS],
    plans: [...DEFAULT_PLANS],
    settings: { ...DEFAULT_PLATFORM_SETTINGS },
  },
  adminClaimHash: null,
};

let pgInitialized = false;
let pgLoaded = false;

async function ensurePgTableAndLoad(): Promise<void> {
  try {
    if (!(await apiDb.isDatabaseReady())) return;
    if (!pgInitialized) {
      await apiDb.query(`
        CREATE TABLE IF NOT EXISTS kiri_studio_state (
          key text PRIMARY KEY,
          payload jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      pgInitialized = true;
    }
    if (!pgLoaded) {
      const res = await apiDb.query(
        `SELECT payload FROM kiri_studio_state WHERE key = $1`,
        ['singleton']
      );
      if (res.rows[0]?.payload && typeof res.rows[0].payload === 'object') {
        const loaded = res.rows[0].payload as Partial<StudioStateData>;
        if (loaded.profiles) state.profiles = loaded.profiles;
        if (Array.isArray(loaded.projects)) state.projects = loaded.projects;
        if (Array.isArray(loaded.chats)) state.chats = loaded.chats;
        if (loaded.chatMessages) state.chatMessages = loaded.chatMessages;
        if (Array.isArray(loaded.generations)) state.generations = loaded.generations;
        if (Array.isArray(loaded.apiLogs)) state.apiLogs = loaded.apiLogs;
        if (Array.isArray(loaded.payments)) state.payments = loaded.payments;
        if (Array.isArray(loaded.vaultFiles)) state.vaultFiles = loaded.vaultFiles;
        if (Array.isArray(loaded.processedWebhookTxs)) state.processedWebhookTxs = loaded.processedWebhookTxs;
        if (Array.isArray(loaded.credentials)) state.credentials = loaded.credentials;
        if (loaded.config) {
          state.config = {
            models: loaded.config.models || [...DEFAULT_MODELS],
            providers: loaded.config.providers || [...DEFAULT_PROVIDERS],
            plans: loaded.config.plans || [...DEFAULT_PLANS],
            settings: loaded.config.settings || { ...DEFAULT_PLATFORM_SETTINGS },
          };
        }
        if (typeof loaded.adminClaimHash === 'string') {
          state.adminClaimHash = loaded.adminClaimHash;
        }
      }
      pgLoaded = true;
    }
  } catch (error) {
    console.warn('[studioStore] PostgreSQL load fallback:', error instanceof Error ? error.message : error);
  }
}

async function persistPgState(): Promise<void> {
  try {
    if (!(await apiDb.isDatabaseReady())) return;
    await ensurePgTableAndLoad();
    await apiDb.query(
      `INSERT INTO kiri_studio_state (key, payload, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()`,
      ['singleton', JSON.stringify(state)]
    );
  } catch (error) {
    console.warn('[studioStore] PostgreSQL persist fallback:', error instanceof Error ? error.message : error);
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function hashPasscode(passcode: string, salt?: string): string {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, usedSalt, 64).toString('hex');
  return `${usedSalt}:${derived}`;
}

function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function getOrCreateProfile(apiUser: {
  id: string;
  name: string;
  email: string;
  bio: string;
  role: 'user' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}): Promise<UserProfile> {
  await ensurePgTableAndLoad();
  let extra = state.profiles[apiUser.id];
  if (!extra) {
    extra = {
      username: (apiUser.email.split('@')[0] || 'creator').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 64),
      avatarUrl: SAMPLE_MEDIA_ASSETS.avatar,
      persona: 'general',
      preferredLang: state.config.settings.defaultLanguage || 'km',
      telegramUsername: '',
      plan: 'free',
      status: 'active',
      credits: state.config.settings.starterCredits ?? 250,
      totalGenerations: 0,
      createdAt: apiUser.createdAt || new Date().toISOString(),
      updatedAt: apiUser.updatedAt || new Date().toISOString(),
    };
    state.profiles[apiUser.id] = extra;
    await persistPgState();
  }

  return {
    uid: apiUser.id,
    email: apiUser.email,
    displayName: apiUser.name,
    bio: apiUser.bio || '',
    role: apiUser.role,
    ...extra,
  };
}

export async function updateProfileExtras(
  uid: string,
  updates: Partial<{
    username: string;
    avatarUrl: string;
    persona: PersonaType;
    preferredLang: Language;
    telegramUsername: string;
  }>
): Promise<UserProfile | null> {
  await ensurePgTableAndLoad();
  const apiUser = await apiUserModel.findById(uid);
  if (!apiUser) return null;
  const profile = await getOrCreateProfile(apiUser);
  const extra = state.profiles[uid];
  if (updates.username !== undefined) extra.username = updates.username.slice(0, 64);
  if (updates.avatarUrl !== undefined) extra.avatarUrl = updates.avatarUrl.slice(0, 500);
  if (updates.persona !== undefined) extra.persona = updates.persona;
  if (updates.preferredLang !== undefined) extra.preferredLang = updates.preferredLang;
  if (updates.telegramUsername !== undefined) {
    extra.telegramUsername = updates.telegramUsername.slice(0, 64);
  }
  extra.updatedAt = new Date().toISOString();
  await persistPgState();
  return { ...profile, ...extra };
}

export async function getUserBootstrap(apiUser: {
  id: string;
  name: string;
  email: string;
  bio: string;
  role: 'user' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}) {
  await ensurePgTableAndLoad();
  const profile = await getOrCreateProfile(apiUser);
  const uid = apiUser.id;
  return {
    profile,
    projects: state.projects.filter((p) => p.userId === uid),
    chats: state.chats.filter((c) => c.userId === uid),
    generations: state.generations.filter((g) => g.userId === uid).slice(0, 60),
    apiLogs: state.apiLogs.filter((l) => l.userId === uid).slice(0, 50),
    payments: state.payments.filter((p) => p.userId === uid).slice(0, 20),
    config: state.config,
    adminClaimed: Boolean(state.adminClaimHash || process.env.ADMIN_PASSCODE),
  };
}

export async function getPublicStudioConfig() {
  await ensurePgTableAndLoad();
  return state.config;
}

export async function createProjectItem(
  uid: string,
  input: { title: string; description?: string; category: PersonaType }
): Promise<ProjectItem> {
  await ensurePgTableAndLoad();
  const now = new Date().toISOString();
  const item: ProjectItem = {
    id: makeId('proj'),
    userId: uid,
    title: input.title.trim().slice(0, 140),
    description: (input.description || '').trim().slice(0, 500),
    category: input.category,
    status: 'active',
    itemCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  state.projects.unshift(item);
  await persistPgState();
  return item;
}

export async function deleteProjectItem(uid: string, isAdmin: boolean, projectId: string): Promise<boolean> {
  await ensurePgTableAndLoad();
  const idx = state.projects.findIndex(
    (p) => p.id === projectId && (p.userId === uid || isAdmin)
  );
  if (idx === -1) return false;
  state.projects.splice(idx, 1);
  await persistPgState();
  return true;
}

export async function createChatSession(
  uid: string,
  input: { title: string; model: string; mode: ChatSession['mode'] }
): Promise<ChatSession> {
  await ensurePgTableAndLoad();
  const now = new Date().toISOString();
  const chat: ChatSession = {
    id: makeId('chat'),
    userId: uid,
    title: input.title.trim().slice(0, 80) || 'New Conversation',
    model: input.model.slice(0, 80),
    mode: input.mode,
    messageCount: 0,
    lastMessagePreview: '',
    createdAt: now,
    updatedAt: now,
  };
  state.chats.unshift(chat);
  state.chatMessages[chat.id] = [];
  await persistPgState();
  return chat;
}

export async function deleteChatSession(uid: string, chatId: string): Promise<boolean> {
  await ensurePgTableAndLoad();
  const idx = state.chats.findIndex((c) => c.id === chatId && c.userId === uid);
  if (idx === -1) return false;
  state.chats.splice(idx, 1);
  delete state.chatMessages[chatId];
  await persistPgState();
  return true;
}

export async function listChatMessagesForUser(uid: string, chatId: string): Promise<ChatMessage[] | null> {
  await ensurePgTableAndLoad();
  const chat = state.chats.find((c) => c.id === chatId && c.userId === uid);
  if (!chat) return null;
  return state.chatMessages[chatId] || [];
}

export async function appendChatTurn(
  uid: string,
  chatId: string,
  input: {
    userContent?: string;
    assistantContent?: string;
    model: string;
    mode: ChatSession['mode'];
    creditsUsed?: number;
  }
): Promise<{ chat: ChatSession; messages: ChatMessage[]; credits: number } | null> {
  await ensurePgTableAndLoad();
  const chat = state.chats.find((c) => c.id === chatId && c.userId === uid);
  if (!chat) return null;
  const list = state.chatMessages[chatId] || [];

  if (input.userContent) {
    list.push({
      id: makeId('msg_u'),
      chatId,
      userId: uid,
      role: 'user',
      content: input.userContent.slice(0, 30000),
      model: input.model,
      createdAt: new Date().toISOString(),
    });
  }
  if (input.assistantContent) {
    list.push({
      id: makeId('msg_a'),
      chatId,
      userId: uid,
      role: 'assistant',
      content: input.assistantContent.slice(0, 30000),
      model: input.model,
      createdAt: new Date().toISOString(),
    });
    if (chat.messageCount === 0 && input.userContent) {
      chat.title = input.userContent.slice(0, 60);
    }
    chat.lastMessagePreview = input.assistantContent.slice(0, 140);
  }
  chat.model = input.model;
  chat.mode = input.mode;
  chat.messageCount = list.length;
  chat.updatedAt = new Date().toISOString();
  state.chatMessages[chatId] = list;

  const extra = state.profiles[uid];
  if (extra && input.assistantContent) {
    extra.credits = Math.max(0, extra.credits - Math.max(0, input.creditsUsed || 0));
    extra.totalGenerations += 1;
    extra.updatedAt = new Date().toISOString();
  }

  await persistPgState();
  return { chat, messages: list, credits: extra?.credits ?? 0 };
}

export async function recordGenerationItem(
  uid: string,
  input: {
    category: GenerationRecord['category'];
    toolType: string;
    model: string;
    prompt: string;
    outputText?: string;
    mediaUrl?: string;
    aspectRatio?: string;
    languagePair?: string;
    creditsUsed: number;
    status: 'completed' | 'failed';
    endpoint: string;
    statusCode: number;
    latencyMs: number;
    errorMessage?: string;
    projectId?: string;
  }
) {
  await ensurePgTableAndLoad();
  const now = new Date().toISOString();
  const gen: GenerationRecord = {
    id: makeId('gen'),
    userId: uid,
    projectId: input.projectId?.slice(0, 128),
    category: input.category,
    toolType: input.toolType.slice(0, 64),
    model: input.model.slice(0, 80),
    prompt: input.prompt.slice(0, 8000),
    outputText: input.outputText?.slice(0, 40000),
    mediaUrl: input.mediaUrl?.slice(0, 120000),
    aspectRatio: input.aspectRatio?.slice(0, 16),
    languagePair: input.languagePair?.slice(0, 64),
    creditsUsed: Math.max(0, Math.round(input.creditsUsed)),
    status: input.status,
    createdAt: now,
  };
  state.generations.unshift(gen);

  const log: ApiLogRecord = {
    id: makeId('log'),
    userId: uid,
    provider: 'Google Gemini',
    model: input.model.slice(0, 80),
    endpoint: input.endpoint.slice(0, 120),
    category: input.category,
    statusCode: Math.max(100, Math.min(599, Math.round(input.statusCode))),
    status: input.status === 'completed' ? 'success' : 'error',
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    creditsUsed: input.status === 'completed' ? Math.max(0, Math.round(input.creditsUsed)) : 0,
    errorMessage: input.errorMessage?.slice(0, 500),
    createdAt: now,
  };
  state.apiLogs.unshift(log);

  const extra = state.profiles[uid];
  if (extra && input.status === 'completed') {
    extra.credits = Math.max(0, extra.credits - gen.creditsUsed);
    extra.totalGenerations += 1;
    extra.updatedAt = now;
  }

  if (input.status === 'completed' && input.projectId) {
    const proj = state.projects.find((p) => p.id === input.projectId && p.userId === uid);
    if (proj) {
      proj.itemCount = (proj.itemCount || 0) + 1;
      proj.updatedAt = now;
    }
  }

  await persistPgState();
  return { generation: gen, log, credits: extra?.credits ?? 0 };
}

export async function recordApiLogOnly(
  uid: string,
  input: {
    provider: string;
    model: string;
    endpoint: string;
    category: string;
    statusCode: number;
    status: 'success' | 'error';
    latencyMs: number;
    creditsUsed: number;
    errorMessage?: string;
  }
): Promise<ApiLogRecord> {
  await ensurePgTableAndLoad();
  const log: ApiLogRecord = {
    id: makeId('log'),
    userId: uid,
    provider: input.provider.slice(0, 64),
    model: input.model.slice(0, 80),
    endpoint: input.endpoint.slice(0, 120),
    category: input.category.slice(0, 40),
    statusCode: Math.max(100, Math.min(599, Math.round(input.statusCode))),
    status: input.status,
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    creditsUsed: Math.max(0, Math.round(input.creditsUsed)),
    errorMessage: input.errorMessage?.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  state.apiLogs.unshift(log);
  await persistPgState();
  return log;
}

export async function deleteGenerationItem(
  uid: string,
  isAdmin: boolean,
  generationId: string
): Promise<boolean> {
  await ensurePgTableAndLoad();
  const idx = state.generations.findIndex(
    (g) => g.id === generationId && (g.userId === uid || isAdmin)
  );
  if (idx === -1) return false;
  state.generations.splice(idx, 1);
  await persistPgState();
  return true;
}

export async function assignGenerationProject(
  uid: string,
  generationId: string,
  newProjectId: string
): Promise<boolean> {
  await ensurePgTableAndLoad();
  const gen = state.generations.find((g) => g.id === generationId && g.userId === uid);
  if (!gen) return false;
  const prevId = gen.projectId || '';
  if (prevId === newProjectId) return true;
  gen.projectId = newProjectId || undefined;
  const now = new Date().toISOString();
  if (prevId) {
    const prevProj = state.projects.find((p) => p.id === prevId && p.userId === uid);
    if (prevProj) {
      prevProj.itemCount = Math.max(0, prevProj.itemCount - 1);
      prevProj.updatedAt = now;
    }
  }
  if (newProjectId) {
    const nextProj = state.projects.find((p) => p.id === newProjectId && p.userId === uid);
    if (nextProj) {
      nextProj.itemCount = (nextProj.itemCount || 0) + 1;
      nextProj.updatedAt = now;
    }
  }
  await persistPgState();
  return true;
}

export async function submitPaymentOrderItem(
  uid: string,
  userEmail: string,
  input: {
    planId: PaymentOrder['planId'];
    paymentMethod: PaymentOrder['paymentMethod'];
    referenceCode?: string;
  }
): Promise<PaymentOrder> {
  await ensurePgTableAndLoad();
  const pkg = resolveOrderPackage(input.planId, state.config.plans);
  if (!pkg) {
    throw new Error('Invalid subscription plan or credit pack.');
  }
  const now = new Date().toISOString();
  const order: PaymentOrder = {
    id: makeId('pay'),
    userId: uid,
    userEmail,
    planId: input.planId,
    amountUsd: pkg.amountUsd,
    amountKhr: Math.round(pkg.amountUsd * 4100),
    creditsAdded: pkg.creditsAdded,
    paymentMethod: input.paymentMethod,
    status: 'pending',
    referenceCode: (input.referenceCode || `KIRI-${Date.now().toString().slice(-6)}`).slice(0, 80),
    createdAt: now,
    updatedAt: now,
  };
  state.payments.unshift(order);
  await persistPgState();
  return order;
}

export async function createKhqrCheckoutOrder(
  uid: string,
  userEmail: string,
  planId: PaymentOrder['planId']
): Promise<PaymentOrder> {
  await ensurePgTableAndLoad();
  const pkg = resolveOrderPackage(planId, state.config.plans);
  if (!pkg) {
    throw new Error('Invalid subscription plan or credit pack.');
  }
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const expiresAt = new Date(nowDate.getTime() + 15 * 60 * 1000).toISOString();
  const referenceCode = `KHQR-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const { khqrString, khqrMd5, amountKhr } = buildKhqrPayload({
    referenceCode,
    amountUsd: pkg.amountUsd,
    billLabel: pkg.label,
  });
  const khqrQrSvg = await renderKhqrSvg(khqrString);

  const order: PaymentOrder = {
    id: makeId('pay'),
    userId: uid,
    userEmail,
    planId,
    amountUsd: pkg.amountUsd,
    amountKhr,
    creditsAdded: pkg.creditsAdded,
    paymentMethod: 'aba_khqr',
    status: 'pending',
    referenceCode,
    khqrString,
    khqrMd5,
    khqrQrSvg,
    expiresAt,
    createdAt: now,
    updatedAt: now,
  };

  state.payments.unshift(order);
  await persistPgState();
  return order;
}

export async function getPaymentOrderForUser(
  uid: string,
  isAdmin: boolean,
  orderId: string
): Promise<{ order: PaymentOrder; credits: number; plan: PlanType } | null> {
  await ensurePgTableAndLoad();
  const order = state.payments.find(
    (p) => p.id === orderId && (p.userId === uid || isAdmin)
  );
  if (!order) return null;
  const extra = state.profiles[order.userId];
  return {
    order,
    credits: extra?.credits ?? 0,
    plan: extra?.plan ?? 'free',
  };
}

export async function settleKhqrOrderWebhook(input: {
  orderId?: string;
  referenceCode?: string;
  khqrMd5?: string;
  transactionId?: string;
  amountUsd?: number;
  amountKhr?: number;
  currency?: string;
  status?: string;
  paidAt?: string;
  source?: 'khqr_webhook' | 'admin_test_webhook';
}): Promise<{
  ok: boolean;
  statusCode: number;
  idempotent?: boolean;
  order?: PaymentOrder;
  error?: string;
}> {
  await ensurePgTableAndLoad();

  const normalizedStatus = String(input.status || 'PAID').toUpperCase();
  if (normalizedStatus !== 'PAID' && normalizedStatus !== 'SUCCESS' && normalizedStatus !== 'COMPLETED') {
    if (normalizedStatus === 'FAILED' || normalizedStatus === 'CANCELLED' || normalizedStatus === 'EXPIRED') {
      const target = state.payments.find(
        (p) =>
          (input.orderId && p.id === input.orderId) ||
          (input.khqrMd5 && p.khqrMd5 === input.khqrMd5) ||
          (input.referenceCode && p.referenceCode === input.referenceCode)
      );
      if (target && target.status === 'pending') {
        target.status = 'rejected';
        target.updatedAt = new Date().toISOString();
        await persistPgState();
      }
      return { ok: true, statusCode: 200, order: target };
    }
    return { ok: false, statusCode: 400, error: 'Unsupported KHQR webhook payment status.' };
  }

  const order = state.payments.find(
    (p) =>
      (input.orderId && p.id === input.orderId) ||
      (input.khqrMd5 && p.khqrMd5 === input.khqrMd5) ||
      (input.referenceCode && p.referenceCode === input.referenceCode)
  );
  if (!order) {
    return { ok: false, statusCode: 404, error: 'Matching KHQR order not found.' };
  }

  const txId = String(input.transactionId || `tx_${Date.now()}`).slice(0, 120);
  if (order.status === 'approved' || state.processedWebhookTxs.includes(txId)) {
    return { ok: true, statusCode: 200, idempotent: true, order };
  }
  if (order.status === 'rejected') {
    return { ok: false, statusCode: 409, error: 'Order was already cancelled or rejected.' };
  }

  // Validate settled amount matches order amount
  const currency = String(input.currency || 'USD').toUpperCase();
  if (currency === 'KHR' && typeof input.amountKhr === 'number') {
    const expectedKhr = order.amountKhr || Math.round(order.amountUsd * 4100);
    if (input.amountKhr < expectedKhr - 100) {
      return { ok: false, statusCode: 400, error: 'Settled KHR amount is below order total.' };
    }
  } else if (typeof input.amountUsd === 'number') {
    if (input.amountUsd < order.amountUsd - 0.01) {
      return { ok: false, statusCode: 400, error: 'Settled USD amount is below order total.' };
    }
  } else if (input.source !== 'admin_test_webhook') {
    return { ok: false, statusCode: 400, error: 'Missing settled payment amount in webhook payload.' };
  }

  const now = new Date().toISOString();
  order.status = 'approved';
  order.gatewayTxId = txId;
  order.paidAt = input.paidAt || now;
  order.settlementSource = input.source || 'khqr_webhook';
  order.updatedAt = now;

  state.processedWebhookTxs.unshift(txId);
  if (state.processedWebhookTxs.length > 500) {
    state.processedWebhookTxs = state.processedWebhookTxs.slice(0, 500);
  }

  const apiUser = await apiUserModel.findById(order.userId);
  if (apiUser) {
    await getOrCreateProfile(apiUser);
    const extra = state.profiles[order.userId];
    extra.credits += order.creditsAdded;
    if (order.planId === 'pro' || order.planId === 'business') {
      extra.plan = order.planId;
    }
    extra.updatedAt = now;
  }

  state.apiLogs.unshift({
    id: makeId('log'),
    userId: order.userId,
    provider: 'Bakong KHQR Webhook',
    model: order.planId,
    endpoint: '/api/webhooks/khqr',
    category: 'payment',
    statusCode: 200,
    status: 'success',
    latencyMs: 12,
    creditsUsed: 0,
    createdAt: now,
  });

  await persistPgState();
  return { ok: true, statusCode: 200, idempotent: false, order };
}

export async function listMediaVaultItems(uid: string): Promise<MediaVaultFile[]> {
  await ensurePgTableAndLoad();
  return state.vaultFiles.filter((f) => f.userId === uid && f.status !== 'failed');
}

export async function createMediaVaultItem(
  uid: string,
  input: {
    id: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    storageBackend: 'r2' | 'local';
    objectKey: string;
  }
): Promise<MediaVaultFile> {
  await ensurePgTableAndLoad();
  const now = new Date().toISOString();
  const item: MediaVaultFile = {
    id: input.id,
    userId: uid,
    fileName: input.fileName.slice(0, 255),
    contentType: input.contentType.slice(0, 128),
    sizeBytes: Math.max(1, Math.round(input.sizeBytes)),
    storageBackend: input.storageBackend,
    objectKey: input.objectKey,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  state.vaultFiles.unshift(item);
  await persistPgState();
  return item;
}

export async function getMediaVaultItemForUser(
  uid: string,
  fileId: string,
  isAdmin = false
): Promise<MediaVaultFile | null> {
  await ensurePgTableAndLoad();
  return (
    state.vaultFiles.find(
      (f) => f.id === fileId && (f.userId === uid || isAdmin)
    ) || null
  );
}

export async function markMediaVaultItemReady(
  uid: string,
  fileId: string,
  updates: { sizeBytes?: number; etag?: string; playbackUrl?: string }
): Promise<MediaVaultFile | null> {
  await ensurePgTableAndLoad();
  const item = state.vaultFiles.find((f) => f.id === fileId && f.userId === uid);
  if (!item) return null;
  item.status = 'ready';
  if (updates.sizeBytes !== undefined) item.sizeBytes = updates.sizeBytes;
  if (updates.etag !== undefined) item.etag = updates.etag;
  if (updates.playbackUrl !== undefined) item.playbackUrl = updates.playbackUrl;
  item.updatedAt = new Date().toISOString();
  await persistPgState();
  return item;
}

export async function deleteMediaVaultItem(
  uid: string,
  fileId: string,
  isAdmin = false
): Promise<MediaVaultFile | null> {
  await ensurePgTableAndLoad();
  const idx = state.vaultFiles.findIndex(
    (f) => f.id === fileId && (f.userId === uid || isAdmin)
  );
  if (idx === -1) return null;
  const [removed] = state.vaultFiles.splice(idx, 1);
  await persistPgState();
  return removed;
}

export async function claimAdminAccess(uid: string, passcode: string): Promise<{ ok: boolean; error?: string }> {
  await ensurePgTableAndLoad();
  const trimmed = passcode.trim();
  if (trimmed.length < 4) {
    return { ok: false, error: 'Admin passcode must be at least 4 characters.' };
  }

  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode) {
    const a = Buffer.from(trimmed);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, error: 'Invalid admin passcode.' };
    }
    await apiUserModel.updateRole(uid, 'admin');
    await persistPgState();
    return { ok: true };
  }

  // First-run admin claim when ADMIN_PASSCODE env var is unset
  if (!state.adminClaimHash) {
    state.adminClaimHash = hashPasscode(trimmed);
    await apiUserModel.updateRole(uid, 'admin');
    await persistPgState();
    return { ok: true };
  }

  if (!verifyPasscodeHash(trimmed, state.adminClaimHash)) {
    return { ok: false, error: 'Admin passcode does not match the claimed workspace key.' };
  }
  await apiUserModel.updateRole(uid, 'admin');
  await persistPgState();
  return { ok: true };
}

export async function getAdminDataset() {
  await ensurePgTableAndLoad();
  const users = await apiUserModel.findAll();
  const fullUsers = await Promise.all(users.map((u) => getOrCreateProfile(u)));
  return {
    users: fullUsers,
    generations: state.generations.slice(0, 100),
    payments: state.payments.slice(0, 100),
    logs: state.apiLogs.slice(0, 100),
    credentials: state.credentials.slice(0, 50),
  };
}

export async function adminUpdateUserFields(
  targetUid: string,
  updates: Partial<Pick<UserProfile, 'credits' | 'plan' | 'role' | 'status'>>
): Promise<UserProfile | null> {
  await ensurePgTableAndLoad();
  const apiUser = await apiUserModel.findById(targetUid);
  if (!apiUser) return null;
  if (updates.role !== undefined) {
    await apiUserModel.updateRole(targetUid, updates.role);
  }
  const profile = await getOrCreateProfile(apiUser);
  const extra = state.profiles[targetUid];
  if (updates.credits !== undefined) extra.credits = Math.max(0, Math.round(updates.credits));
  if (updates.plan !== undefined) extra.plan = updates.plan;
  if (updates.status !== undefined) extra.status = updates.status;
  extra.updatedAt = new Date().toISOString();
  await persistPgState();
  return {
    ...profile,
    ...extra,
    role: updates.role !== undefined ? updates.role : apiUser.role,
  };
}

export async function adminReviewPaymentOrder(
  orderId: string,
  decision: 'approved' | 'rejected'
): Promise<PaymentOrder | null> {
  await ensurePgTableAndLoad();
  const order = state.payments.find((p) => p.id === orderId);
  if (!order) return null;
  const wasApproved = order.status === 'approved';
  order.status = decision;
  if (decision === 'approved' && !order.settlementSource) {
    order.settlementSource = 'admin_manual';
  }
  order.updatedAt = new Date().toISOString();
  if (decision === 'approved' && !wasApproved) {
    const apiUser = await apiUserModel.findById(order.userId);
    if (apiUser) {
      await getOrCreateProfile(apiUser);
      const extra = state.profiles[order.userId];
      extra.credits += order.creditsAdded;
      if (order.planId === 'pro' || order.planId === 'business') {
        extra.plan = order.planId;
      }
      extra.updatedAt = new Date().toISOString();
    }
  }
  await persistPgState();
  return order;
}

export async function adminSaveConfigSection(
  id: 'models' | 'providers' | 'plans' | 'settings',
  payload: { items?: unknown[]; settingsMap?: Record<string, unknown> }
) {
  await ensurePgTableAndLoad();
  if (id === 'models' && Array.isArray(payload.items)) {
    state.config.models = payload.items as StudioModelConfig[];
  } else if (id === 'providers' && Array.isArray(payload.items)) {
    state.config.providers = payload.items as StudioProviderConfig[];
  } else if (id === 'plans' && Array.isArray(payload.items)) {
    state.config.plans = payload.items as StudioPlanConfig[];
  } else if (id === 'settings' && payload.settingsMap) {
    state.config.settings = {
      ...state.config.settings,
      ...(payload.settingsMap as Partial<StudioPlatformSettings>),
    };
  }
  await persistPgState();
  return state.config;
}

export async function adminCreateCredentialItem(
  createdBy: string,
  input: { label: string; provider: string; maskedPrefix: string }
): Promise<AdminCredential> {
  await ensurePgTableAndLoad();
  const cred: AdminCredential = {
    id: makeId('cred'),
    label: input.label.trim().slice(0, 100),
    provider: input.provider.trim().slice(0, 64),
    maskedPrefix: input.maskedPrefix.trim().slice(0, 32),
    status: 'active',
    createdBy,
    createdAt: new Date().toISOString(),
  };
  state.credentials.unshift(cred);
  await persistPgState();
  return cred;
}

export async function adminRevokeCredentialItem(credId: string): Promise<boolean> {
  await ensurePgTableAndLoad();
  const cred = state.credentials.find((c) => c.id === credId);
  if (!cred) return false;
  cred.status = 'revoked';
  await persistPgState();
  return true;
}
