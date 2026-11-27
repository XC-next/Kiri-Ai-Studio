const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendCreated } = require('../utils/response');
const messagesService = require('../services/messages.service');

const list = asyncHandler(async (req, res) => (
  sendSuccess(res, await messagesService.listMessages(req.user.id))
));

const create = asyncHandler(async (req, res) => (
  sendCreated(res, await messagesService.createMessage(req.user.id, req.body), 'Message sent')
));

const markRead = asyncHandler(async (req, res) => (
  sendSuccess(res, await messagesService.markRead(req.params.id, req.user.id), { message: 'Message marked as read' })
));

module.exports = { list, create, markRead };
