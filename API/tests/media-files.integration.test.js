const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { app } = require('../src/app');
const { env } = require('../src/config/environment');
const storage = require('../src/config/storage');
const { query, closeDatabase } = require('../src/config/database');

const mediaIntegrationTest = env.databaseUrl && storage.configured ? test : test.skip;

const request = async (server, path, options = {}) => {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    ...options,
    headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  return { status: response.status, body: await response.json() };
};

mediaIntegrationTest('presigned media upload flow stores metadata and serves the object', async () => {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const email = `media-integration-${crypto.randomUUID()}@example.com`;
  const content = Buffer.from('media integration test content');
  let userId;

  try {
    const registration = await request(server, '/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Media Integration', email, password: 'IntegrationPassword123!' },
    });
    assert.equal(registration.status, 201);
    userId = registration.body.data.user.id;
    const token = registration.body.data.token;
    const headers = { authorization: `Bearer ${token}` };

    const upload = await request(server, '/api/v1/files/upload-url', {
      method: 'POST',
      headers,
      body: { fileName: 'integration.bin', contentType: 'application/octet-stream', sizeBytes: content.length },
    });
    assert.equal(upload.status, 201);

    const uploaded = await fetch(upload.body.data.uploadUrl, {
      method: 'PUT',
      headers: upload.body.data.requiredHeaders,
      body: content,
    });
    assert.equal(uploaded.ok, true);

    const complete = await request(server, `/api/v1/files/${upload.body.data.file.id}/complete`, {
      method: 'POST',
      headers,
    });
    assert.equal(complete.status, 200);
    assert.equal(complete.body.data.status, 'ready');

    const download = await request(server, `/api/v1/files/${upload.body.data.file.id}/download-url`, { headers });
    assert.equal(download.status, 200);
    const downloaded = await fetch(download.body.data.downloadUrl);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), content);

    const deleted = await request(server, `/api/v1/files/${upload.body.data.file.id}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(deleted.status, 200);
  } finally {
    try {
      if (userId) await query('DELETE FROM users WHERE id = $1', [userId]);
    } finally {
      await closeDatabase();
      await new Promise((resolve) => server.close(resolve));
    }
  }
});
