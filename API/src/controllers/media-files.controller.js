const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendCreated } = require('../utils/response');
const mediaFilesService = require('../services/media-files.service');

const list = asyncHandler(async (req, res) => (
  sendSuccess(res, await mediaFilesService.listFiles(req.user.id))
));

const createUpload = asyncHandler(async (req, res) => (
  sendCreated(res, await mediaFilesService.createUpload(req.user.id, req.body), 'Upload URL created')
));

const completeUpload = asyncHandler(async (req, res) => (
  sendSuccess(res, await mediaFilesService.completeUpload(req.user.id, req.params.id), { message: 'Upload completed' })
));

const createDownload = asyncHandler(async (req, res) => (
  sendSuccess(res, await mediaFilesService.createDownload(req.user.id, req.params.id))
));

const remove = asyncHandler(async (req, res) => {
  await mediaFilesService.deleteFile(req.user.id, req.params.id);
  return sendSuccess(res, null, { message: 'File deleted' });
});

module.exports = { list, createUpload, completeUpload, createDownload, remove };
