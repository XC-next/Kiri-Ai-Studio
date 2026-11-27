const {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const path = require('node:path');
const { env } = require('./environment');

const configured = Boolean(
  env.storageBucket &&
  env.storageRegion &&
  env.storageAccessKeyId &&
  env.storageSecretAccessKey
);
const credentials = env.storageAccessKeyId && env.storageSecretAccessKey
  ? { accessKeyId: env.storageAccessKeyId, secretAccessKey: env.storageSecretAccessKey }
  : undefined;

const client = configured
  ? new S3Client({
    region: env.storageRegion,
    endpoint: env.storageEndpoint,
    forcePathStyle: env.storageForcePathStyle,
    credentials,
  })
  : null;

const assertConfigured = () => {
  if (!client) {
    throw new Error('Object storage is not configured. Add R2_* or S3_* credentials to Secrets.');
  }
};

const safeExtension = (fileName) => {
  const extension = path.extname(fileName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  return extension.slice(0, 16);
};

const buildObjectKey = (userId, fileId, fileName) => (
  `uploads/${userId}/${fileId}${safeExtension(fileName)}`
);

const createUploadUrl = async ({ objectKey, contentType }) => {
  assertConfigured();
  const command = new PutObjectCommand({
    Bucket: env.storageBucket,
    Key: objectKey,
    ContentType: contentType,
  });
  return getSignedUrl(client, command, { expiresIn: env.storageUploadExpiresSeconds });
};

const putObjectBuffer = async ({ objectKey, body, contentType }) => {
  assertConfigured();
  return client.send(new PutObjectCommand({
    Bucket: env.storageBucket,
    Key: objectKey,
    Body: body,
    ContentType: contentType,
  }));
};

const headObject = async (objectKey) => {
  assertConfigured();
  return client.send(new HeadObjectCommand({ Bucket: env.storageBucket, Key: objectKey }));
};

const getObjectBuffer = async (objectKey) => {
  assertConfigured();
  const res = await client.send(new GetObjectCommand({ Bucket: env.storageBucket, Key: objectKey }));
  if (!res.Body) throw new Error('Empty object stream.');
  const bytes = await res.Body.transformToByteArray();
  return {
    buffer: Buffer.from(bytes),
    contentType: res.ContentType || 'application/octet-stream',
  };
};

const createDownloadUrl = async ({ objectKey, fileName, contentType, inline = false }) => {
  assertConfigured();
  const disposition = inline ? 'inline' : 'attachment';
  const safeName = String(fileName || 'file').replace(/["\r\n]/g, '');
  const command = new GetObjectCommand({
    Bucket: env.storageBucket,
    Key: objectKey,
    ResponseContentType: contentType,
    ResponseContentDisposition: `${disposition}; filename="${safeName}"`,
  });
  return getSignedUrl(client, command, { expiresIn: env.storageDownloadExpiresSeconds });
};

const deleteObject = async (objectKey) => {
  assertConfigured();
  await client.send(new DeleteObjectCommand({ Bucket: env.storageBucket, Key: objectKey }));
};

module.exports = {
  configured,
  buildObjectKey,
  createUploadUrl,
  putObjectBuffer,
  headObject,
  getObjectBuffer,
  createDownloadUrl,
  deleteObject,
};
