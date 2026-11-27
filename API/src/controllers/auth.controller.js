const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendCreated } = require('../utils/response');
const authService = require('../services/auth.service');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  return sendCreated(res, result, 'Registration successful');
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  return sendSuccess(res, result, { message: 'Login successful' });
});

const me = asyncHandler(async (req, res) => (
  sendSuccess(res, await authService.getCurrentUser(req.user.id))
));

module.exports = { register, login, me };
