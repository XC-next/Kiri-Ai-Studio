const express = require('express');
const controller = require('../controllers/comments.controller');
const validate = require('../middleware/validation.middleware');
const { authenticate } = require('../middleware/auth.middleware');
const { commentSchema } = require('../validators/comment.validator');

const router = express.Router();

router.get('/posts/:postId/comments', controller.list);
router.post('/posts/:postId/comments', authenticate, validate(commentSchema), controller.create);
router.delete('/comments/:id', authenticate, controller.remove);

module.exports = router;
