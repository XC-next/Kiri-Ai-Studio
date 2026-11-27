const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { env } = require('../config/environment');
const userModel = require('../models/user.model');
const { createHttpError } = require('../utils/httpError');

const createToken = (user) => jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
  expiresIn: env.jwtExpiresIn,
});

const register = async ({ name, email, password }) => {
  if (await userModel.findByEmail(email)) {
    throw createHttpError(409, 'Email is already registered');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await userModel.create({ name, email, passwordHash });
  return { user: userModel.toPublic(user), token: createToken(user) };
};

const login = async ({ email, password }) => {
  const user = await userModel.findByEmail(email);
  const valid = user && await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw createHttpError(401, 'Invalid email or password');
  return { user: userModel.toPublic(user), token: createToken(user) };
};

const getCurrentUser = async (userId) => {
  const user = await userModel.findById(userId);
  if (!user) throw createHttpError(404, 'User not found');
  return userModel.toPublic(user);
};

module.exports = { register, login, getCurrentUser };
