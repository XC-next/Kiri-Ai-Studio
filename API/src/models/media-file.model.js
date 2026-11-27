const { query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { mapMediaFile } = require('../utils/dbMappers');

const mediaFileColumns = `
  id, owner_id, object_key, original_name, content_type, size_bytes,
  status, etag, created_at, updated_at
`;

const findByIdForOwner = async (id, ownerId) => {
  const result = await query(
    `SELECT ${mediaFileColumns}
     FROM media_files
     WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'`,
    [id, ownerId],
  );
  return result.rows[0] ? mapMediaFile(result.rows[0]) : null;
};

const findAllForOwner = async (ownerId) => {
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
