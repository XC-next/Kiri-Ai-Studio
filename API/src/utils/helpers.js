const crypto = require('node:crypto');

const generateId = () => crypto.randomUUID();

const now = () => new Date().toISOString();

const omit = (object, keys) => {
  const result = { ...object };
  keys.forEach((key) => delete result[key]);
  return result;
};

module.exports = { generateId, now, omit };
