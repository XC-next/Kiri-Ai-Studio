import crypto from 'node:crypto';

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

interface TelegramGetMe {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
  can_join_groups?: boolean;
  supports_inline_queries?: boolean;
}

interface TelegramWebhookInfo {
  url: string;
  has_custom_certificate: boolean;
  pending_update_count: number;
  last_error_message?: string;
}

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

function getBotToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured in server secrets.');
  }
  return token;
}

function getAppUrl(): string {
  const raw = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (!raw || raw === 'MY_APP_URL') {
    throw new Error('APP_URL is not configured in server environment.');
  }
  return raw;
}

export function deriveWebhookSecret(botToken: string): string {
  if (process.env.TELEGRAM_WEBHOOK_SECRET?.trim()) {
    return process.env.TELEGRAM_WEBHOOK_SECRET.trim();
  }
  return crypto
    .createHmac('sha256', botToken)
    .update('kiri-ai-studio-webhook-secret-v1')
    .digest('hex')
    .slice(0, 48);
}

export function verifyWebhookSecretHeader(headerValue: string | undefined): boolean {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !headerValue) return false;
  const expected = deriveWebhookSecret(token);
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function callTelegramApi<T>(method: string, body?: Record<string, unknown>): Promise<T> {
  const token = getBotToken();
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = (await res.json()) as TelegramApiResponse<T>;
  if (!res.ok || !data.ok || data.result === undefined) {
    throw new Error(data.description || `Telegram API ${method} failed.`);
  }
  return data.result;
}

export async function getTelegramBotStatus(): Promise<TelegramBotStatus> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (!token) {
    return {
      configured: false,
      webhookActive: false,
      pendingUpdateCount: 0,
      miniAppUrl: appUrl && appUrl !== 'MY_APP_URL' ? appUrl : undefined,
    };
  }

  const [me, webhook] = await Promise.all([
    callTelegramApi<TelegramGetMe>('getMe'),
    callTelegramApi<TelegramWebhookInfo>('getWebhookInfo'),
  ]);

  let safeWebhookUrl = '';
  if (webhook.url) {
    try {
      const parsed = new URL(webhook.url);
      safeWebhookUrl = `${parsed.origin}${parsed.pathname}`;
    } catch {
      safeWebhookUrl = '';
    }
  }

  return {
    configured: true,
    botId: me.id,
    botName: me.first_name,
    botUsername: me.username,
    webhookUrl: safeWebhookUrl || undefined,
    webhookActive: Boolean(webhook.url),
    pendingUpdateCount: webhook.pending_update_count || 0,
    lastError: webhook.last_error_message,
    miniAppUrl: appUrl && appUrl !== 'MY_APP_URL' ? appUrl : undefined,
  };
}

export async function configureTelegramMiniAppWebhook(): Promise<TelegramBotStatus> {
  const token = getBotToken();
  const appUrl = getAppUrl();
  if (!appUrl.startsWith('https://')) {
    throw new Error('Telegram Mini App & Webhook require an HTTPS APP_URL.');
  }

  const webhookUrl = `${appUrl}/api/telegram/webhook`;
  const secretToken = deriveWebhookSecret(token);

  await callTelegramApi<boolean>('setWebhook', {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ['message', 'callback_query'],
  });

  await callTelegramApi<boolean>('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: 'Kiri AI Studio',
      web_app: { url: appUrl },
    },
  });

  await callTelegramApi<boolean>('setMyCommands', {
    commands: [
      { command: 'start', description: 'Open Kiri AI Studio Mini App' },
      { command: 'create', description: 'Launch AI Image, Voice & Video Studio' },
      { command: 'help', description: 'View available AI Studio tools' },
    ],
  });

  return getTelegramBotStatus();
}

export async function handleTelegramWebhookUpdate(update: {
  message?: {
    chat?: { id: number };
    from?: { first_name?: string; language_code?: string };
    text?: string;
  };
}) {
  const chatId = update.message?.chat?.id;
  if (!chatId) return;

  const text = (update.message?.text || '').trim();
  const firstName = update.message?.from?.first_name || 'Creator';
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const hasValidHttpsApp = appUrl.startsWith('https://');

  const isHelp = text.startsWith('/help');
  const isCreate = text.startsWith('/create');

  let replyText = '';
  if (isHelp) {
    replyText = [
      `✨ *Kiri AI Studio — ឧបករណ៍ AI ទាំង ៧ ផ្នែក*`,
      `• AI Chat (Khmer, Code, Document)`,
      `• AI Image (Text-to-Image & Image-to-Image)`,
      `• AI Voice & Text-to-Speech (Khmer & Multilingual)`,
      `• AI Translation (Khmer ↔ EN / ZH / JA / KO & .SRT)`,
      `• AI Video (Script, Subtitles & Omni 1.2 Flash)`,
      ``,
      `Tap the button below to launch the Mini App Studio.`,
    ].join('\n');
  } else if (isCreate) {
    replyText = `🎨 Ready to create, ${firstName}! Open Kiri AI Studio to launch your creative workflow.`;
  } else {
    replyText = `សួស្តី ${firstName}! ស្វាគមន៍មកកាន់ *Kiri AI Studio*.\n\nCreate AI visuals, Khmer voiceovers, translations, scripts, and short videos right inside Telegram.`;
  }

  const body: Record<string, unknown> = {
    chat_id: chatId,
    text: replyText,
    parse_mode: 'Markdown',
  };

  if (hasValidHttpsApp) {
    body.reply_markup = {
      inline_keyboard: [
        [
          {
            text: '🚀 Open Kiri AI Studio',
            web_app: { url: appUrl },
          },
        ],
      ],
    };
  }

  await callTelegramApi('sendMessage', body);
}
