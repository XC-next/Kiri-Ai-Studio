const { isDatabaseReady, query } = require('../config/database');
const { generateId } = require('../utils/helpers');
const { omit } = require('../utils/helpers');
const { mapUser } = require('../utils/dbMappers');

const userColumns = `
  id, name, email, password_hash, bio, role, created_at, updated_at
`;

// In-memory store used automatically when DATABASE_URL is unset or unreachable
const memoryUsers = new Map();

const findAll = async () => {
  if (!(await isDatabaseReady())) {
    return Array.from(memoryUsers.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  const result = await query(`SELECT ${userColumns} FROM users ORDER BY created_at DESC, id DESC`);
  return result.rows.map(mapUser);
};

const findById = async (id) => {
  if (!(await isDatabaseReady())) {
    return memoryUsers.get(id) || null;
  }
  const result = await query(`SELECT ${userColumns} FROM users WHERE id = $1`, [id]);
  return result.rows[0] ? mapUser(result.rows[0]) : null;
};

const findByIds = async (ids) => {
  if (ids.length === 0) return [];
  if (!(await isDatabaseReady())) {
    return ids.map((id) => memoryUsers.get(id)).filter(Boolean);
  }
  const result = await query(
    `SELECT ${userColumns} FROM users WHERE id = ANY($1::uuid[])`,
    [ids],
  );
  return result.rows.map(mapUser);
};

const findByEmail = async (email) => {
  if (!(await isDatabaseReady())) {
    const target = String(email || '').toLowerCase();
    for (const user of memoryUsers.values()) {
      if (user.email.toLowerCase() === target) return user;
    }
    return null;
  }
  const result = await query(`SELECT ${userColumns} FROM users WHERE lower(email) = lower($1)`, [email]);
  return result.rows[0] ? mapUser(result.rows[0]) : null;
};

const create = async ({ name, email, passwordHash, role = 'user' }) => {
  if (!(await isDatabaseReady())) {
    const nowIso = new Date().toISOString();
    const user = {
      id: generateId(),
      name,
      email: email.toLowerCase(),
      passwordHash,
      bio: '',
      role: role === 'admin' ? 'admin' : 'user',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    memoryUsers.set(user.id, user);
    return user;
  }
  const result = await query(
    `INSERT INTO users (id, name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${userColumns}`,
    [generateId(), name, email.toLowerCase(), passwordHash, role === 'admin' ? 'admin' : 'user'],
  );
  return mapUser(result.rows[0]);
};

const update = async (id, changes) => {
  if (!(await isDatabaseReady())) {
    const existing = memoryUsers.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...(changes.name !== undefined ? { name: changes.name } : {}),
      ...(changes.bio !== undefined ? { bio: changes.bio } : {}),
      updatedAt: new Date().toISOString(),
    };
    memoryUsers.set(id, updated);
    return updated;
  }
  const fields = [];
  const values = [];

  if (changes.name !== undefined) {
    values.push(changes.name);
    fields.push(`name = $${values.length}`);
  }
  if (changes.bio !== undefined) {
    values.push(changes.bio);
    fields.push(`bio = $${values.length}`);
  }
  if (fields.length === 0) return findById(id);

  values.push(id);
  const result = await query(
    `UPDATE users
     SET ${fields.join(', ')}, updated_at = now()
     WHERE id = $${values.length}
     RETURNING ${userColumns}`,
    values,
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
};

const updateRole = async (id, role) => {
  const safeRole = role === 'admin' ? 'admin' : 'user';
  if (!(await isDatabaseReady())) {
    const existing = memoryUsers.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      role: safeRole,
      updatedAt: new Date().toISOString(),
    };
    memoryUsers.set(id, updated);
    return updated;
  }
  const result = await query(
    `UPDATE users SET role = $1, updated_at = now() WHERE id = $2 RETURNING ${userColumns}`,
    [safeRole, id],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
};

const remove = async (id) => {
  if (!(await isDatabaseReady())) {
    return memoryUsers.delete(id);
  }
  const result = await query('DELETE FROM users WHERE id = $1', [id]);
  return result.rowCount > 0;
};

const toPublic = (user) => (user ? omit(user, ['passwordHash']) : null);

module.exports = {
  findAll,
  findById,
  findByIds,
  findByEmail,
  create,
  update,
  updateRole,
  remove,
  toPublic,
};
