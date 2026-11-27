const { app } = require('./app');
const { env } = require('./config/environment');
const { checkConnection, closeDatabase } = require('./config/database');
const logger = require('./utils/logger');

let server;

const start = async () => {
  await checkConnection();
  server = app.listen(env.port, () => {
    logger.info(`API server running on http://localhost:${env.port}`);
  });
  return server;
};

const shutdown = async (signal) => {
  logger.info(`${signal} received, shutting down`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeDatabase();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  start().catch(async (error) => {
    logger.error(`Unable to start API: ${error.message}`);
    await closeDatabase();
    process.exitCode = 1;
  });
}

module.exports = { start };
