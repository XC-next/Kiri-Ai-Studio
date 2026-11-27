const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendCreated } = require('../utils/response');
const postsService = require('../services/posts.service');

const list = asyncHandler(async (req, res) => (
  sendSuccess(res, await postsService.listPosts(req.query.authorId))
));

const getById = asyncHandler(async (req, res) => (
  sendSuccess(res, await postsService.getPost(req.params.id))
));

const create = asyncHandler(async (req, res) => (
  sendCreated(res, await postsService.createPost(req.user.id, req.body), 'Post created')
));

const update = asyncHandler(async (req, res) => (
  sendSuccess(res, await postsService.updatePost(req.params.id, req.user.id, req.body), { message: 'Post updated' })
));

const remove = asyncHandler(async (req, res) => {
  await postsService.deletePost(req.params.id, req.user.id);
  return sendSuccess(res, null, { message: 'Post deleted' });
});

module.exports = { list, getById, create, update, remove };
