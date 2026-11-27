import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MEDIA_DIR = path.resolve(os.tmpdir(), 'kiri-studio-media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
  'video/mp4': 'mp4',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
};

const MAX_FILES = 150;

export function saveMediaAsset(buffer: Buffer, mimeType: string): {
  mediaId: string;
  url: string;
  mimeType: string;
} {
  const ext = MIME_TO_EXT[mimeType] || 'bin';
  const id = `kiri_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const targetPath = path.resolve(MEDIA_DIR, id);

  if (!targetPath.startsWith(MEDIA_DIR + path.sep)) {
    throw new Error('Invalid media destination path.');
  }

  fs.writeFileSync(targetPath, buffer);
  pruneOldAssets();

  return {
    mediaId: id,
    url: `/api/media/${id}`,
    mimeType,
  };
}

export function readMediaAsset(mediaId: string): {
  buffer: Buffer;
  mimeType: string;
  filename: string;
} | null {
  if (!/^[a-zA-Z0-9_\-]+\.(png|jpg|webp|wav|mp3|mp4)$/.test(mediaId)) {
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

function pruneOldAssets() {
  try {
    const entries = fs
      .readdirSync(MEDIA_DIR)
      .map((name) => {
        const full = path.resolve(MEDIA_DIR, name);
        return { full, mtimeMs: fs.statSync(full).mtimeMs };
      })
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
