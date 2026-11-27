const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { env } = require('./environment');

const wantsSsl =
  env.dbSsl ||
  /[?&]sslmode=(require|verify-ca|verify-full|no-verify)/i.test(env.databaseUrl || '') ||
  /[?&]ssl=true/i.test(env.databaseUrl || '');

let pool = null;
if (env.databaseUrl) {
  try {
    pool = new Pool({
      connectionString: env.databaseUrl,
      max: env.dbPoolMax,
      idleTimeoutMillis: env.dbIdleTimeoutMs,
      connectionTimeoutMillis: Math.min(env.dbConnectionTimeoutMs || 5000, 3000),
      ssl: wantsSsl ? { rejectUnauthorized: false } : undefined,
    });
    pool.on('error', (error) => {
      console.error('[database] idle client error:', error?.message || error);
    });
  } catch (error) {
    console.warn('[database] Invalid DATABASE_URL; using in-memory fallback:', error?.message || error);
    pool = null;
  }
}

let dbReadyState = null; // null = unchecked, true = ready, false = fallback
let dbCheckPromise = null;
let lastFailureAt = 0;
let schemaMigrated = false;

const getPool = () => {
  if (!pool) {
    throw new Error('DATABASE_URL is not configured. Add it to your .env file.');
  }
  return pool;
};

const query = (text, values) => getPool().query(text, values);

const runMigrationsIfNeeded = async () => {
  if (schemaMigrated || !pool) return;
  const migrationsDir = path.resolve(__dirname, '../../migrations');
  if (fs.existsSync(migrationsDir)) {
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      if (sql.trim()) {
        await pool.query(sql);
      }
    }
  }
  schemaMigrated = true;
};

const isDatabaseReady = async () => {
  if (!pool) return false;
  if (dbReadyState === true) return true;
  if (dbReadyState === false && Date.now() - lastFailureAt < 30000) {
    return false;
  }
  if (!dbCheckPromise) {
    dbCheckPromise = (async () => {
      let timer = null;
      try {
        await Promise.race([
          (async () => {
            await pool.query('SELECT 1 AS ok');
            await runMigrationsIfNeeded();
          })(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('DB connection probe timed out')), 2500);
          }),
        ]);
        dbReadyState = true;
        return true;
      } catch (error) {
        dbReadyState = false;
        lastFailureAt = Date.now();
        console.warn(
          '[database] PostgreSQL unreachable; using in-memory fallback:',
          error?.code || error?.message || 'connection failed'
        );
        return false;
      } finally {
        if (timer) clearTimeout(timer);
        dbCheckPromise = null;
      }
    })();
  }
  return dbCheckPromise;
};

const getCachedDatabaseReady = () => Boolean(pool && dbReadyState === true);

const checkConnection = async () => {
  await query('SELECT 1 AS ok');
  return true;
};

const withTransaction = async (callback) => {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const closeDatabase = async () => {
  if (pool) await pool.end();
};

module.exports = {
  pool,
  query,
  isDatabaseReady,
  getCachedDatabaseReady,
  checkConnection,
  withTransaction,
  closeDatabase,
};
