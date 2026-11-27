const log = (level, message, metadata = {}) => {
  const context = Object.keys(metadata).length ? ` ${JSON.stringify(metadata)}` : '';
  console[level](`[${new Date().toISOString()}] ${message}${context}`);
};

module.exports = {
  info: (message, metadata) => log('log', message, metadata),
  error: (message, metadata) => log('error', message, metadata),
};
