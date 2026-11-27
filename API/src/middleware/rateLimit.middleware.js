const { isIP } = require('node:net');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { env } = require('../config/environment');

function extractIpFromForwarded(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') return null;
  const entries = headerValue.split(',');
  // Take the rightmost entry added by the closest proxy hop to avoid client spoofing
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const match = entries[i].match(/(?:^|;)\s*for=(?:"([^"]+)"|([^\s;,]+))/i);
    if (!match) continue;
    let raw = (match[1] || match[2] || '').trim();
    if (!raw || raw.startsWith('_') || raw === 'unknown') continue;
    if (raw.startsWith('[')) {
      const endBracket = raw.indexOf(']');
      if (endBracket !== -1) {
        raw = raw.slice(1, endBracket);
      }
    } else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(raw)) {
      raw = raw.split(':')[0];
    }
    if (isIP(raw)) return raw;
  }
  return null;
}

module.exports = rateLimit({
  windowMs: env.rateLimitWindowMs,
  limit: env.rateLimitMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const reqIp = req.ip && isIP(req.ip) ? req.ip : null;
    const isLoopback = !reqIp || reqIp === '127.0.0.1' || reqIp === '::1' || reqIp === '::ffff:127.0.0.1';
    const forwardedIp = extractIpFromForwarded(req.headers.forwarded);
    const clientIp = (!isLoopback ? reqIp : forwardedIp || reqIp) || '127.0.0.1';
    return ipKeyGenerator(clientIp);
  },
  message: {
    success: false,
    message: 'Too many requests, please try again later',
  },
});
