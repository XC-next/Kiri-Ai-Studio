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

const configured = Boolean(env.storageBucket && env.storageRegion);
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
    throw new Error('Object storage is not configured. Add S3_BUCKET and S3_REGION to .env.');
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

const headObject = async (objectKey) => {
  assertConfigured();
  return client.send(new HeadObjectCommand({ Bucket: env.storageBucket, Key: objectKey }));
};

const createDownloadUrl = async ({ objectKey, fileName, contentType }) => {
  assertConfigured();
  const command = new GetObjectCommand({
    Bucket: env.storageBucket,
    Key: objectKey,
    ResponseContentType: contentType,
    ResponseContentDisposition: `attachment; filename="${fileName.replace(/["\r\n]/g, '')}"`,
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
  headObject,
  createDownloadUrl,
  deleteObject,
};
