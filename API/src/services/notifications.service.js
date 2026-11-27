const notificationModel = require('../models/notification.model');
const { createHttpError } = require('../utils/httpError');

const listNotifications = async (userId) => notificationModel.findForUser(userId);

const markRead = async (id, userId) => {
  const notification = await notificationModel.markRead(id, userId);
  if (!notification) throw createHttpError(404, 'Notification not found');
  return notification;
};

module.exports = { listNotifications, markRead };
