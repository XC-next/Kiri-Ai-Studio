const express = require('express');
const controller = require('../controllers/media-files.controller');
const validate = require('../middleware/validation.middleware');
const { authenticate } = require('../middleware/auth.middleware');
const { uploadRequestSchema } = require('../validators/media-file.validator');

const router = express.Router();

router.use(authenticate);
router.get('/', controller.list);
router.post('/upload-url', validate(uploadRequestSchema), controller.createUpload);
router.post('/:id/complete', controller.completeUpload);
router.get('/:id/download-url', controller.createDownload);
router.delete('/:id', controller.remove);

module.exports = router;
