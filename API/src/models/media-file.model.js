const { isDatabaseReady, query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { mapMediaFile } = require('../utils/dbMappers');

const mediaFileColumns = `
  id, owner_id, object_key, original_name, content_type, size_bytes,
  status, etag, created_at, updated_at
`;

const memoryMediaFiles = new Map();

const findByIdForOwner = async (id, ownerId) => {
  if (!(await isDatabaseReady())) {
    const item = memoryMediaFiles.get(id);
    if (!item || item.ownerId !== ownerId || item.status === 'deleted') return null;
    return item;
  }
  const result = await query(
    `SELECT ${mediaFileColumns}
     FROM media_files
     WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'`,
    [id, ownerId],
  );
  return result.rows[0] ? mapMediaFile(result.rows[0]) : null;
};

const findAllForOwner = async (ownerId) => {
  if (!(await isDatabaseReady())) {
    return Array.from(memoryMediaFiles.values())
      .filter((f) => f.ownerId === ownerId && f.status !== 'deleted')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
  const result = await query(
    `SELECT ${mediaFileColumns}
     FROM media_files
     WHERE owner_id = $1 AND status <> 'deleted'
     ORDER BY created_at DESC, id DESC`,
    [ownerId],
  );
  return result.rows.map(mapMediaFile);
};

const create = async ({ id = generateId(), ownerId, objectKey, originalName, contentType, sizeBytes }) => {
  if (!(await isDatabaseReady())) {
    const nowIso = new Date().toISOString();
    const record = {
      id,
      ownerId,
      objectKey,
      originalName,
      contentType,
      sizeBytes,
      status: 'pending',
      etag: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    memoryMediaFiles.set(id, record);
    return record;
  }
  const result = await query(
    `INSERT INTO media_files
      (id, owner_id, object_key, original_name, content_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${mediaFileColumns}`,
    [id, ownerId, objectKey, originalName, contentType, sizeBytes],
  );
  return mapMediaFile(result.rows[0]);
};

const markReady = async (id, ownerId, { sizeBytes, etag }) => {
  if (!(await isDatabaseReady())) {
    const existing = memoryMediaFiles.get(id);
    if (!existing || existing.ownerId !== ownerId || existing.status !== 'pending') return null;
    const updated = {
      ...existing,
      status: 'ready',
      sizeBytes,
      etag: etag || null,
      updatedAt: new Date().toISOString(),
    };
    memoryMediaFiles.set(id, updated);
    return updated;
  }
  const result = await query(
    `UPDATE media_files
     SET status = 'ready', size_bytes = $1, etag = $2, updated_at = now()
     WHERE id = $3 AND owner_id = $4 AND status = 'pending'
     RETURNING ${mediaFileColumns}`,
    [sizeBytes, etag || null, id, ownerId],
  );
  return result.rows[0] ? mapMediaFile(result.rows[0]) : null;
};

const markFailed = async (id, ownerId) => {
  if (!(await isDatabaseReady())) {
    const existing = memoryMediaFiles.get(id);
    if (!existing || existing.ownerId !== ownerId || existing.status !== 'pending') return null;
    const updated = { ...existing, status: 'failed', updatedAt: new Date().toISOString() };
    memoryMediaFiles.set(id, updated);
    return updated;
  }
  const result = await query(
    `UPDATE media_files
     SET status = 'failed', updated_at = now()
     WHERE id = $1 AND owner_id = $2 AND status = 'pending'
     RETURNING ${mediaFileColumns}`,
    [id, ownerId],
  );
  return result.rows[0] ? mapMediaFile(result.rows[0]) : null;
};

const markDeleted = async (id, ownerId) => {
  if (!(await isDatabaseReady())) {
    const existing = memoryMediaFiles.get(id);
    if (!existing || existing.ownerId !== ownerId || existing.status === 'deleted') return null;
    const updated = { ...existing, status: 'deleted', updatedAt: new Date().toISOString() };
    memoryMediaFiles.set(id, updated);
    return updated;
  }
  const result = await query(
    `UPDATE media_files
     SET status = 'deleted', updated_at = now()
     WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'
     RETURNING ${mediaFileColumns}`,
    [id, ownerId],
  );
  return result.rows[0] ? mapMediaFile(result.rows[0]) : null;
};

module.exports = { findByIdForOwner, findAllForOwner, create, markReady, markFailed, markDeleted };
