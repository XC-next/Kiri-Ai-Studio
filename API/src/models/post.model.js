const { query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { mapPost } = require('../utils/dbMappers');

const postColumns = `
  id, author_id, title, content, created_at, updated_at
`;

const findAll = async ({ authorId } = {}) => {
  const values = [];
  let whereClause = '';
  if (authorId) {
    values.push(authorId);
    whereClause = 'WHERE author_id = $1';
  }

  const result = await query(
    `SELECT ${postColumns} FROM posts ${whereClause} ORDER BY created_at DESC, id DESC`,
    values,
  );
  return result.rows.map(mapPost);
};

const findById = async (id) => {
  const result = await query(`SELECT ${postColumns} FROM posts WHERE id = $1`, [id]);
  return result.rows[0] ? mapPost(result.rows[0]) : null;
};

const create = async ({ authorId, title, content }) => {
  const result = await query(
    `INSERT INTO posts (id, author_id, title, content)
     VALUES ($1, $2, $3, $4)
     RETURNING ${postColumns}`,
    [generateId(), authorId, title, content],
  );
  return mapPost(result.rows[0]);
};

const update = async (id, changes) => {
  const fields = [];
  const values = [];

  if (changes.title !== undefined) {
    values.push(changes.title);
    fields.push(`title = $${values.length}`);
  }
  if (changes.content !== undefined) {
    values.push(changes.content);
    fields.push(`content = $${values.length}`);
  }
  if (fields.length === 0) return findById(id);

  values.push(id);
  const result = await query(
    `UPDATE posts
     SET ${fields.join(', ')}, updated_at = now()
     WHERE id = $${values.length}
     RETURNING ${postColumns}`,
    values,
  );
  return result.rows[0] ? mapPost(result.rows[0]) : null;
};

const remove = async (id) => {
  const result = await query('DELETE FROM posts WHERE id = $1', [id]);
  return result.rowCount > 0;
};

module.exports = { findAll, findById, create, update, remove };
