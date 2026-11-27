const express = require('express');
const { sendSuccess } = require('../utils/response');
const authRoutes = require('./auth.routes');
const usersRoutes = require('./users.routes');
const postsRoutes = require('./posts.routes');
const commentsRoutes = require('./comments.routes');
const messagesRoutes = require('./messages.routes');
const notificationsRoutes = require('./notifications.routes');
const mediaFilesRoutes = require('./media-files.routes');

const router = express.Router();

router.get('/health', (req, res) => sendSuccess(res, {
  status: 'ok',
  timestamp: new Date().toISOString(),
}));

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/posts', postsRoutes);
router.use('/', commentsRoutes);
router.use('/messages', messagesRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/files', mediaFilesRoutes);

module.exports = router;
