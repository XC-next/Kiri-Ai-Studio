import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

const require = createRequire(import.meta.url);
const apiEnvModule = require('../../API/src/config/environment.js') as {
  env: { jwtSecret: string; jwtExpiresIn: string };
};
const apiUserModel = require('../../API/src/models/user.model.js') as {
  findById: (id: string) => Promise<{
    id: string;
    name: string;
    email: string;
    bio: string;
    role: 'user' | 'admin';
    createdAt: unknown;
    updatedAt: unknown;
  } | null>;
};

// Ephemeral in-memory signing secret fallback when SESSION_SECRET is unset
const SERVER_SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: 'user' | 'admin';
  authMethod: 'custom_api' | 'telegram';
  telegramId?: string;
  telegramUsername?: string;
  rawToken?: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export interface TelegramVerifiedData {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  languageCode?: string;
  photoUrl?: string;
}

/**
 * Cryptographically verify Telegram Mini App initData using HMAC-SHA256
 * per official Telegram Mini Apps specification.
 */
export function verifyTelegramInitData(initData: string): TelegramVerifiedData {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    throw new Error(
      'TELEGRAM_BOT_TOKEN is not configured on the server. Configure it in Settings > Secrets or sign in with your Kiri account.'
    );
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) {
    throw new Error('Invalid Telegram initData: missing or malformed signature hash.');
  }

  const authDateStr = params.get('auth_date');
  const authDate = authDateStr ? Number(authDateStr) : 0;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!authDate || Number.isNaN(authDate) || nowSeconds - authDate > 86400) {
    throw new Error('Telegram initData signature has expired. Please reopen the Mini App.');
  }

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      pairs.push(`${key}=${value}`);
    }
  });
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const hashBuf = Buffer.from(hash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');
  if (
    hashBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(hashBuf, computedBuf)
  ) {
    throw new Error('Telegram initData signature verification failed.');
  }

  const userJson = params.get('user');
  if (!userJson) {
    throw new Error('Telegram initData does not contain user payload.');
  }

  const parsedUser = JSON.parse(userJson) as {
    id?: number;
    first_name?: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    photo_url?: string;
  };

  if (!parsedUser.id || !parsedUser.first_name) {
    throw new Error('Telegram user payload is incomplete.');
  }

  return {
    id: String(parsedUser.id),
    firstName: parsedUser.first_name,
    lastName: parsedUser.last_name,
    username: parsedUser.username,
    languageCode: parsedUser.language_code,
    photoUrl: parsedUser.photo_url,
  };
}

export function signTelegramSessionToken(tgUser: TelegramVerifiedData): string {
  const payload = {
    uid: `tg_${tgUser.id}`,
    email: `${tgUser.username || tgUser.id}@telegram.kiri.local`,
    emailVerified: false,
    displayName: [tgUser.firstName, tgUser.lastName].filter(Boolean).join(' '),
    role: 'user' as const,
    authMethod: 'telegram' as const,
    telegramId: tgUser.id,
    telegramUsername: tgUser.username || '',
    exp: Math.floor(Date.now() / 1000) + 86400,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `tg.${encoded}.${sig}`;
}

function verifyTelegramSessionToken(token: string): AuthenticatedUser | null {
  if (!token.startsWith('tg.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthenticatedUser & {
    exp?: number;
  };
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return {
    uid: payload.uid,
    email: payload.email,
    emailVerified: false,
    displayName: payload.displayName,
    role: 'user',
    authMethod: 'telegram',
    telegramId: payload.telegramId,
    telegramUsername: payload.telegramUsername,
  };
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token.' });
    return;
  }

  // 1. Check server-signed Telegram session token
  if (token.startsWith('tg.')) {
    const tgUser = verifyTelegramSessionToken(token);
    if (!tgUser) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired Telegram session.' });
      return;
    }
    req.authUser = tgUser;
    next();
    return;
  }

  // 2. Verify Custom Modular REST API JWT Token (/api/v1/auth)
  try {
    const decoded = jwt.verify(token, apiEnvModule.env.jwtSecret) as {
      sub?: string;
      role?: string;
    };
    if (!decoded?.sub) {
      res.status(401).json({ error: 'Unauthorized: Invalid token subject.' });
      return;
    }
    const user = await apiUserModel.findById(decoded.sub);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized: User account no longer exists.' });
      return;
    }
    req.authUser = {
      uid: user.id,
      email: user.email,
      emailVerified: true,
      displayName: user.name,
      role: user.role === 'admin' ? 'admin' : 'user',
      authMethod: 'custom_api',
      rawToken: token,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired authentication token.' });
  }
}

export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = req.authUser;
  if (!user || user.authMethod !== 'custom_api' || user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator role required.' });
    return;
  }
  next();
}
