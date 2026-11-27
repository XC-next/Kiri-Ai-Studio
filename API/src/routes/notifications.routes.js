const express = require('express');
const controller = require('../controllers/notifications.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authenticate);
router.get('/', controller.list);
router.patch('/:id/read', controller.markRead);

module.exports = router;
