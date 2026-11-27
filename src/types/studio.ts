export type Language = 'km' | 'en';
export type PersonaType = 'tiktok' | 'youtube' | 'business' | 'general';
export type UserRole = 'user' | 'admin';
export type PlanType = 'free' | 'pro' | 'business';
export type NavTab = 'home' | 'tools' | 'create' | 'history' | 'profile' | 'admin';

export type ToolCategoryId =
  | 'chat'
  | 'image'
  | 'voice'
  | 'tts'
  | 'translation'
  | 'video'
  | 'api';

export type CreateToolTab = ToolCategoryId | 'workflows';

export interface TelegramBotStatus {
  configured: boolean;
  botId?: number;
  botName?: string;
  botUsername?: string;
  webhookUrl?: string;
  webhookActive: boolean;
  pendingUpdateCount: number;
  lastError?: string;
  miniAppUrl?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  username?: string;
  bio?: string;
  avatarUrl?: string;
  persona: PersonaType;
  preferredLang: Language;
  telegramId?: string;
  telegramUsername?: string;
  role: UserRole;
  plan: PlanType;
  status: 'active' | 'suspended';
  credits: number;
  totalGenerations: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectItem {
  id: string;
  userId: string;
  title: string;
  description?: string;
  category: PersonaType;
  status: 'active' | 'archived';
  itemCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatSession {
  id: string;
  userId: string;
  projectId?: string;
  title: string;
  model: string;
  mode: 'assistant' | 'code' | 'document' | 'khmer';
  messageCount: number;
  lastMessagePreview?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  createdAt?: unknown;
}

export interface GenerationRecord {
  id: string;
  userId: string;
  projectId?: string;
  category: 'image' | 'voice' | 'tts' | 'translation' | 'video' | 'chat';
  toolType: string;
  model: string;
  prompt: string;
  outputText?: string;
  mediaUrl?: string;
  aspectRatio?: string;
  languagePair?: string;
  creditsUsed: number;
  status: 'completed' | 'failed';
  createdAt?: unknown;
}

export interface ApiLogRecord {
  id: string;
  userId: string;
  provider: string;
  model: string;
  endpoint: string;
  category: string;
  statusCode: number;
  status: 'success' | 'error';
  latencyMs: number;
  creditsUsed: number;
  errorMessage?: string;
  createdAt?: unknown;
}

export interface PaymentOrder {
  id: string;
  userId: string;
  userEmail: string;
  planId: 'pro' | 'business' | 'credits_500' | 'credits_2000';
  amountUsd: number;
  amountKhr?: number;
  creditsAdded: number;
  paymentMethod: 'aba_khqr' | 'telegram_stars' | 'card';
  status: 'pending' | 'approved' | 'rejected';
  referenceCode?: string;
  khqrString?: string;
  khqrMd5?: string;
  khqrQrSvg?: string;
  gatewayTxId?: string;
  paidAt?: string;
  expiresAt?: string;
  settlementSource?: 'khqr_webhook' | 'admin_manual' | 'admin_test_webhook';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaVaultFile {
  id: string;
  userId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  storageBackend: 'r2' | 'local';
  objectKey: string;
  status: 'pending' | 'ready' | 'failed';
  etag?: string;
  playbackUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudStorageStatus {
  r2Configured: boolean;
  backend: 'r2' | 'local-fallback';
  bucket: string | null;
  endpointHost: string | null;
  maxFileSizeBytes: number;
  allowedMimeTypes: string[];
  khqrWebhookConfigured: boolean;
}

export interface StudioModelConfig {
  id: string;
  name: string;
  provider: string;
  category: ToolCategoryId;
  creditCost: number;
  enabled: boolean;
  badge: string;
  description: string;
}

export interface StudioProviderConfig {
  id: string;
  name: string;
  endpoint: string;
  status: 'operational' | 'degraded' | 'disabled';
  capabilities: string[];
  latencyTargetMs: number;
}

export interface StudioPlanConfig {
  id: PlanType;
  name: string;
  audience: string;
  monthlyPriceUsd: number;
  monthlyCredits: number;
  features: string[];
}

export interface StudioPlatformSettings {
  starterCredits: number;
  maintenanceMode: boolean;
  allowTelegramAuth: boolean;
  defaultLanguage: Language;
  maxPromptLength: number;
}

export interface AdminCredential {
  id: string;
  label: string;
  provider: string;
  maskedPrefix: string;
  status: 'active' | 'revoked';
  createdBy?: string;
  createdAt?: unknown;
}
