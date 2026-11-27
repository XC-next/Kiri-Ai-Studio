const messageModel = require('../models/message.model');
const userModel = require('../models/user.model');
const { createHttpError } = require('../utils/httpError');

const withUsers = async (messages) => {
  const userIds = [...new Set(messages.flatMap((message) => [message.senderId, message.recipientId]))];
  const users = await userModel.findByIds(userIds);
  const usersById = new Map(users.map((user) => [user.id, userModel.toPublic(user)]));
  return messages.map((message) => ({
    ...message,
    sender: usersById.get(message.senderId) || null,
    recipient: usersById.get(message.recipientId) || null,
  }));
};

const listMessages = async (userId) => withUsers(await messageModel.findForUser(userId));

const createMessage = async (senderId, { recipientId, content }) => {
  if (!await userModel.findById(recipientId)) throw createHttpError(404, 'Recipient not found');
  if (senderId === recipientId) throw createHttpError(400, 'You cannot message yourself');
  return (await withUsers([await messageModel.create({ senderId, recipientId, content })]))[0];
};

const markRead = async (id, userId) => {
  const message = await messageModel.findById(id);
  if (!message) throw createHttpError(404, 'Message not found');
  if (message.recipientId !== userId) throw createHttpError(403, 'Only the recipient can mark a message as read');
  return (await withUsers([await messageModel.markRead(id)]))[0];
};

module.exports = { listMessages, createMessage, markRead };
