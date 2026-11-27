const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../src/app');

const request = (server, path, options = {}) => new Promise((resolve, reject) => {
  const address = server.address();
  const request = require('node:http').request({
    hostname: '127.0.0.1',
    port: address.port,
    path,
    method: options.method || 'GET',
    headers: options.headers,
  }, (response) => {
    let body = '';
    response.on('data', (chunk) => { body += chunk; });
    response.on('end', () => resolve({ statusCode: response.statusCode, body: JSON.parse(body) }));
  });
  request.on('error', reject);
  request.end(options.body);
});

test('file routes require authentication', async () => {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const response = await request(server, '/api/v1/files');
    assert.equal(response.statusCode, 401);
    assert.equal(response.body.success, false);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
