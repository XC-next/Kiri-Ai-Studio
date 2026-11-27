const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendCreated } = require('../utils/response');
const commentsService = require('../services/comments.service');

const list = asyncHandler(async (req, res) => (
  sendSuccess(res, await commentsService.listComments(req.params.postId))
));

const create = asyncHandler(async (req, res) => (
  sendCreated(res, await commentsService.createComment(req.params.postId, req.user.id, req.body.content), 'Comment created')
));

const remove = asyncHandler(async (req, res) => {
  await commentsService.deleteComment(req.params.id, req.user.id);
  return sendSuccess(res, null, { message: 'Comment deleted' });
});

module.exports = { list, create, remove };
