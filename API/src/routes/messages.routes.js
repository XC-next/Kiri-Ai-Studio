const express = require('express');
const controller = require('../controllers/messages.controller');
const validate = require('../middleware/validation.middleware');
const { authenticate } = require('../middleware/auth.middleware');
const { messageSchema } = require('../validators/message.validator');

const router = express.Router();

router.use(authenticate);
router.get('/', controller.list);
router.post('/', validate(messageSchema), controller.create);
router.patch('/:id/read', controller.markRead);

module.exports = router;
