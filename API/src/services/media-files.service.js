const mediaFileModel = require('../models/media-file.model');
const storage = require('../config/storage');
const { env } = require('../config/environment');
const { generateId } = require('../utils/helpers');
const { createHttpError } = require('../utils/httpError');

const ensureStorage = () => {
  if (!storage.configured) {
    throw createHttpError(503, 'Object storage is not configured');
  }
};

const toPublic = ({ objectKey, ...file }) => file;

const listFiles = async (ownerId) => (
  (await mediaFileModel.findAllForOwner(ownerId)).map(toPublic)
);

const createUpload = async (ownerId, { fileName, contentType, sizeBytes }) => {
  ensureStorage();
  const id = generateId();
  const objectKey = storage.buildObjectKey(ownerId, id, fileName);
  const file = await mediaFileModel.create({
    id, ownerId, objectKey, originalName: fileName, contentType, sizeBytes,
  });

  try {
    const uploadUrl = await storage.createUploadUrl({ objectKey, contentType });
    return {
      file: toPublic(file),
      uploadUrl,
      expiresIn: env.storageUploadExpiresSeconds,
      requiredHeaders: { 'Content-Type': contentType },
    };
  } catch (error) {
    await mediaFileModel.markFailed(id, ownerId);
    throw createHttpError(503, 'Unable to create upload URL');
  }
};

const completeUpload = async (ownerId, id) => {
  ensureStorage();
  const file = await mediaFileModel.findByIdForOwner(id, ownerId);
  if (!file) throw createHttpError(404, 'File not found');
  if (file.status === 'ready') return toPublic(file);
  if (file.status !== 'pending') throw createHttpError(409, 'File is not waiting for upload');

  try {
    const object = await storage.headObject(file.objectKey);
    const actualSize = Number(object.ContentLength || 0);
    if (actualSize !== file.sizeBytes || actualSize > env.maxFileSizeBytes) {
      await mediaFileModel.markFailed(id, ownerId);
      throw createHttpError(400, 'Uploaded file size does not match the requested size');
    }
    const completed = await mediaFileModel.markReady(id, ownerId, {
      sizeBytes: actualSize,
      etag: object.ETag ? object.ETag.replace(/^"|"$/g, '') : null,
    });
    if (!completed) throw createHttpError(409, 'File upload is already being finalized');
    return toPublic(completed);
  } catch (error) {
    if (error.statusCode) throw error;
    throw createHttpError(409, 'Uploaded object was not found in storage');
  }
};

const createDownload = async (ownerId, id) => {
  ensureStorage();
  const file = await mediaFileModel.findByIdForOwner(id, ownerId);
  if (!file) throw createHttpError(404, 'File not found');
  if (file.status !== 'ready') throw createHttpError(409, 'File upload is not complete');
  try {
    const downloadUrl = await storage.createDownloadUrl({
      objectKey: file.objectKey,
      fileName: file.originalName,
      contentType: file.contentType,
    });
    return { file: toPublic(file), downloadUrl, expiresIn: env.storageDownloadExpiresSeconds };
  } catch (error) {
    throw createHttpError(503, 'Unable to create download URL');
  }
};

const deleteFile = async (ownerId, id) => {
  ensureStorage();
  const file = await mediaFileModel.findByIdForOwner(id, ownerId);
  if (!file) throw createHttpError(404, 'File not found');
  try {
    await storage.deleteObject(file.objectKey);
    await mediaFileModel.markDeleted(id, ownerId);
  } catch (error) {
    throw createHttpError(503, 'Unable to delete file from storage');
  }
};

module.exports = { listFiles, createUpload, completeUpload, createDownload, deleteFile };
