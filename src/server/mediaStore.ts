import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const apiStorage = require('../../API/src/config/storage.js') as {
  configured: boolean;
  putObjectBuffer: (params: { objectKey: string; body: Buffer; contentType: string }) => Promise<unknown>;
  getObjectBuffer: (objectKey: string) => Promise<{ buffer: Buffer; contentType: string }>;
};

const MEDIA_DIR = path.resolve(os.tmpdir(), 'kiri-studio-media');
const VAULT_DIR = path.resolve(MEDIA_DIR, 'vault');
fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(VAULT_DIR, { recursive: true });

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/webm': 'weba',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  weba: 'audio/webm',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

const MAX_FILES = 150;

export function saveMediaAsset(buffer: Buffer, mimeType: string): {
  mediaId: string;
  url: string;
  mimeType: string;
  storageBackend?: 'r2' | 'local';
  objectKey?: string;
} {
  const ext = MIME_TO_EXT[mimeType] || 'bin';
  const id = `kiri_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const targetPath = path.resolve(MEDIA_DIR, id);

  if (!targetPath.startsWith(MEDIA_DIR + path.sep)) {
    throw new Error('Invalid media destination path.');
  }

  fs.writeFileSync(targetPath, buffer);
  pruneOldAssets();

  if (apiStorage.configured) {
    const objectKey = `generated/${id}`;
    apiStorage
      .putObjectBuffer({ objectKey, body: buffer, contentType: mimeType })
      .catch((err) => {
        console.warn('[mediaStore] Background R2 upload failed:', err instanceof Error ? err.message : err);
      });
  }

  return {
    mediaId: id,
    url: `/api/media/${id}`,
    mimeType,
    storageBackend: apiStorage.configured ? 'r2' : 'local',
    objectKey: apiStorage.configured ? `generated/${id}` : undefined,
  };
}

export function readMediaAsset(mediaId: string): {
  buffer: Buffer;
  mimeType: string;
  filename: string;
} | null {
  if (!/^[a-zA-Z0-9_\-]+\.(png|jpg|webp|wav|mp3|m4a|ogg|weba|mp4|webm|mov)$/.test(mediaId)) {
    return null;
  }

  const resolvedPath = path.resolve(MEDIA_DIR, mediaId);
  if (!resolvedPath.startsWith(MEDIA_DIR + path.sep)) {
    return null;
  }

  if (!fs.existsSync(resolvedPath)) {
    return null;
  }

  const ext = path.extname(mediaId).slice(1).toLowerCase();
  const mimeType = EXT_TO_MIME[ext] || 'application/octet-stream';
  return {
    buffer: fs.readFileSync(resolvedPath),
    mimeType,
    filename: mediaId,
  };
}

export async function readMediaAssetAsync(mediaId: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  filename: string;
} | null> {
  const local = readMediaAsset(mediaId);
  if (local) return local;
  if (!apiStorage.configured) return null;
  if (!/^[a-zA-Z0-9_\-]+\.(png|jpg|webp|wav|mp3|m4a|ogg|weba|mp4|webm|mov)$/.test(mediaId)) {
    return null;
  }
  try {
    const r2Obj = await apiStorage.getObjectBuffer(`generated/${mediaId}`);
    return {
      buffer: r2Obj.buffer,
      mimeType: r2Obj.contentType,
      filename: mediaId,
    };
  } catch {
    return null;
  }
}

export function saveLocalVaultBuffer(fileId: string, extWithDot: string, buffer: Buffer): string {
  const safeId = fileId.replace(/[^a-zA-Z0-9_\-]/g, '');
  const safeExt = extWithDot.replace(/[^a-zA-Z0-9.]/g, '').slice(0, 16);
  const fileName = `${safeId}${safeExt}`;
  const targetPath = path.resolve(VAULT_DIR, fileName);
  if (!targetPath.startsWith(VAULT_DIR + path.sep)) {
    throw new Error('Invalid vault path.');
  }
  fs.writeFileSync(targetPath, buffer);
  return fileName;
}

export function readLocalVaultFile(storageKey: string): Buffer | null {
  const cleanName = path.basename(storageKey);
  if (!/^[a-zA-Z0-9_\-.]+$/.test(cleanName)) return null;
  const resolved = path.resolve(VAULT_DIR, cleanName);
  if (!resolved.startsWith(VAULT_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return fs.readFileSync(resolved);
}

export function deleteLocalVaultFile(storageKey: string): void {
  const cleanName = path.basename(storageKey);
  if (!/^[a-zA-Z0-9_\-.]+$/.test(cleanName)) return;
  const resolved = path.resolve(VAULT_DIR, cleanName);
  if (!resolved.startsWith(VAULT_DIR + path.sep)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

function pruneOldAssets() {
  try {
    const entries = fs
      .readdirSync(MEDIA_DIR)
      .map((name) => {
        const full = path.resolve(MEDIA_DIR, name);
        const stat = fs.statSync(full);
        return { full, isFile: stat.isFile(), mtimeMs: stat.mtimeMs };
      })
      .filter((entry) => entry.isFile)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    if (entries.length > MAX_FILES) {
      for (const stale of entries.slice(MAX_FILES)) {
        fs.unlinkSync(stale.full);
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}
