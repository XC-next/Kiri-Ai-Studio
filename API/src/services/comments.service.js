const commentModel = require('../models/comment.model');
const postModel = require('../models/post.model');
const userModel = require('../models/user.model');
const { createHttpError } = require('../utils/httpError');

const withAuthors = async (comments) => {
  const authorIds = [...new Set(comments.map((comment) => comment.authorId))];
  const authors = await userModel.findByIds(authorIds);
  const authorsById = new Map(authors.map((author) => [author.id, userModel.toPublic(author)]));
  return comments.map((comment) => ({ ...comment, author: authorsById.get(comment.authorId) || null }));
};

const listComments = async (postId) => {
  if (!await postModel.findById(postId)) throw createHttpError(404, 'Post not found');
  return withAuthors(await commentModel.findByPostId(postId));
};

const createComment = async (postId, authorId, content) => {
  if (!await postModel.findById(postId)) throw createHttpError(404, 'Post not found');
  return (await withAuthors([await commentModel.create({ postId, authorId, content })]))[0];
};

const deleteComment = async (id, userId) => {
  const comment = await commentModel.findById(id);
  if (!comment) throw createHttpError(404, 'Comment not found');
  if (comment.authorId !== userId) throw createHttpError(403, 'You can only delete your own comment');
  await commentModel.remove(id);
};

module.exports = { listComments, createComment, deleteComment };
