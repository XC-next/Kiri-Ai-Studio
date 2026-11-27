const userModel = require('../models/user.model');
const { createHttpError } = require('../utils/httpError');

const listUsers = async (search) => {
  const users = await userModel.findAll();
  return users
    .filter((user) => !search || user.name.toLowerCase().includes(search.toLowerCase()))
    .map(userModel.toPublic);
};

const getUser = async (id) => {
  const user = await userModel.findById(id);
  if (!user) throw createHttpError(404, 'User not found');
  return userModel.toPublic(user);
};

const updateUser = async (id, changes) => {
  const user = await userModel.update(id, changes);
  if (!user) throw createHttpError(404, 'User not found');
  return userModel.toPublic(user);
};

const deleteUser = async (id) => {
  if (!await userModel.remove(id)) throw createHttpError(404, 'User not found');
};

module.exports = { listUsers, getUser, updateUser, deleteUser };
