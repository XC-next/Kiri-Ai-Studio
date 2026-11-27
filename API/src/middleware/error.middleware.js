const { env } = require('../config/environment');
const logger = require('../utils/logger');
const notFoundHandler = (req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

const errorHandler = (error, req, res, next) => {
  const statusCode = error.statusCode || 500;
  if (statusCode >= 500) {
    logger.error(error.stack || error.message, { method: req.method, path: req.originalUrl });
  }

  const body = {
    success: false,
    message: statusCode >= 500 && env.nodeEnv === 'production'
      ? 'Internal server error'
      : error.message,
  };
  if (error.details) body.details = error.details;
  return res.status(statusCode).json(body);
};

module.exports = { notFoundHandler, errorHandler };
