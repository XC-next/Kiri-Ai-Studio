const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const usersService = require('../services/users.service');
const { createHttpError } = require('../utils/httpError');

const list = asyncHandler(async (req, res) => (
  sendSuccess(res, await usersService.listUsers(req.query.search))
));

const getById = asyncHandler(async (req, res) => (
  sendSuccess(res, await usersService.getUser(req.params.id))
));

const update = asyncHandler(async (req, res) => {
  if (req.user.id !== req.params.id && req.user.role !== 'admin') {
    throw createHttpError(403, 'You can only update your own profile');
  }
  return sendSuccess(res, await usersService.updateUser(req.params.id, req.body), { message: 'Profile updated' });
});

const remove = asyncHandler(async (req, res) => {
  if (req.user.id !== req.params.id && req.user.role !== 'admin') {
    throw createHttpError(403, 'You can only delete your own account');
  }
  await usersService.deleteUser(req.params.id);
  return sendSuccess(res, null, { message: 'User deleted' });
});

module.exports = { list, getById, update, remove };
