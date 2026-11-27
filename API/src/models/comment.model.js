const { query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { mapComment } = require('../utils/dbMappers');

const commentColumns = `
  id, post_id, author_id, content, created_at, updated_at
`;

const findById = async (id) => {
  const result = await query(`SELECT ${commentColumns} FROM comments WHERE id = $1`, [id]);
  return result.rows[0] ? mapComment(result.rows[0]) : null;
};

const findByPostId = async (postId) => {
  const result = await query(
    `SELECT ${commentColumns}
     FROM comments
     WHERE post_id = $1
     ORDER BY created_at ASC, id ASC`,
    [postId],
  );
  return result.rows.map(mapComment);
};

const create = async ({ postId, authorId, content }) => {
  const result = await query(
    `INSERT INTO comments (id, post_id, author_id, content)
     VALUES ($1, $2, $3, $4)
     RETURNING ${commentColumns}`,
    [generateId(), postId, authorId, content],
  );
  return mapComment(result.rows[0]);
};

const remove = async (id) => {
  const result = await query('DELETE FROM comments WHERE id = $1', [id]);
  return result.rowCount > 0;
};

module.exports = { findById, findByPostId, create, remove };
