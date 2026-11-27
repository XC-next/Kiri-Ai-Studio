const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const notificationsService = require('../services/notifications.service');

const list = asyncHandler(async (req, res) => (
  sendSuccess(res, await notificationsService.listNotifications(req.user.id))
));

const markRead = asyncHandler(async (req, res) => (
  sendSuccess(res, await notificationsService.markRead(req.params.id, req.user.id), { message: 'Notification marked as read' })
));

module.exports = { list, markRead };
