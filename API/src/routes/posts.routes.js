const express = require('express');
const controller = require('../controllers/posts.controller');
const validate = require('../middleware/validation.middleware');
const { authenticate } = require('../middleware/auth.middleware');
const { postSchema } = require('../validators/post.validator');

const router = express.Router();

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/', authenticate, validate(postSchema), controller.create);
router.patch('/:id', authenticate, validate(postSchema.partial()), controller.update);
router.delete('/:id', authenticate, controller.remove);

module.exports = router;
