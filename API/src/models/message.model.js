const { query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { mapMessage } = require('../utils/dbMappers');

const messageColumns = `
  id, sender_id, recipient_id, content, read_at, created_at
`;

const findById = async (id) => {
  const result = await query(`SELECT ${messageColumns} FROM messages WHERE id = $1`, [id]);
  return result.rows[0] ? mapMessage(result.rows[0]) : null;
};

const findForUser = async (userId) => {
  const result = await query(
    `SELECT ${messageColumns}
     FROM messages
     WHERE sender_id = $1 OR recipient_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId],
  );
  return result.rows.map(mapMessage);
};

const create = async ({ senderId, recipientId, content }) => {
  const result = await query(
    `INSERT INTO messages (id, sender_id, recipient_id, content)
     VALUES ($1, $2, $3, $4)
     RETURNING ${messageColumns}`,
    [generateId(), senderId, recipientId, content],
  );
  return mapMessage(result.rows[0]);
};

const markRead = async (id) => {
  const result = await query(
    `UPDATE messages SET read_at = COALESCE(read_at, now())
     WHERE id = $1
     RETURNING ${messageColumns}`,
    [id],
  );
  return result.rows[0] ? mapMessage(result.rows[0]) : null;
};

module.exports = { findById, findForUser, create, markRead };
