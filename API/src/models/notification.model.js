const { query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { mapNotification } = require('../utils/dbMappers');

const notificationColumns = `
  id, user_id, type, message, read_at, created_at
`;

const findForUser = async (userId) => {
  const result = await query(
    `SELECT ${notificationColumns}
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId],
  );
  return result.rows.map(mapNotification);
};

const create = async ({ userId, type, message }) => {
  const result = await query(
    `INSERT INTO notifications (id, user_id, type, message)
     VALUES ($1, $2, $3, $4)
     RETURNING ${notificationColumns}`,
    [generateId(), userId, type, message],
  );
  return mapNotification(result.rows[0]);
};

const markRead = async (id, userId) => {
  const result = await query(
    `UPDATE notifications SET read_at = COALESCE(read_at, now())
     WHERE id = $1 AND user_id = $2
     RETURNING ${notificationColumns}`,
    [id, userId],
  );
  return result.rows[0] ? mapNotification(result.rows[0]) : null;
};

module.exports = { findForUser, create, markRead };
