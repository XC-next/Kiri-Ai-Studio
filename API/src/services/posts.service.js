const postModel = require('../models/post.model');
const userModel = require('../models/user.model');
const { createHttpError } = require('../utils/httpError');

const withAuthors = async (posts) => {
  const authorIds = [...new Set(posts.map((post) => post.authorId))];
  const authors = await userModel.findByIds(authorIds);
  const authorsById = new Map(authors.map((author) => [author.id, userModel.toPublic(author)]));
  return posts.map((post) => ({ ...post, author: authorsById.get(post.authorId) || null }));
};

const listPosts = async (authorId) => withAuthors(await postModel.findAll({ authorId }));

const getPost = async (id) => {
  const post = await postModel.findById(id);
  if (!post) throw createHttpError(404, 'Post not found');
  return (await withAuthors([post]))[0];
};

const createPost = async (authorId, data) => (
  (await withAuthors([await postModel.create({ authorId, ...data })]))[0]
);

const updatePost = async (id, userId, data) => {
  const post = await postModel.findById(id);
  if (!post) throw createHttpError(404, 'Post not found');
  if (post.authorId !== userId) throw createHttpError(403, 'You can only edit your own post');
  return (await withAuthors([await postModel.update(id, data)]))[0];
};

const deletePost = async (id, userId) => {
  const post = await postModel.findById(id);
  if (!post) throw createHttpError(404, 'Post not found');
  if (post.authorId !== userId) throw createHttpError(403, 'You can only delete your own post');
  await postModel.remove(id);
};

module.exports = { listPosts, getPost, createPost, updatePost, deletePost };
