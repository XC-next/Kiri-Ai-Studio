const jwt = require('jsonwebtoken');
const { env } = require('../config/environment');
const userModel = require('../models/user.model');
const { createHttpError } = require('../utils/httpError');

const getTokenFromRequest = (req) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7);
};

const authenticate = async (req, res, next) => {
  const token = getTokenFromRequest(req);
  if (!token) return next(createHttpError(401, 'Authentication is required'));

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await userModel.findById(payload.sub);
    if (!user) return next(createHttpError(401, 'User no longer exists'));
    req.user = userModel.toPublic(user);
    return next();
  } catch (error) {
    return next(createHttpError(401, 'Invalid or expired token'));
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(createHttpError(403, 'You do not have permission to perform this action'));
  }
  return next();
};

module.exports = { authenticate, authorize };
