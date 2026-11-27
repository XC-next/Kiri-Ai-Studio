const cors = require('cors');
const { env } = require('./environment');

const allowedOrigins = env.corsOrigin === '*'
  ? true
  : env.corsOrigin.split(',').map((origin) => origin.trim());

module.exports = cors({
  origin: allowedOrigins,
  credentials: true,
});
