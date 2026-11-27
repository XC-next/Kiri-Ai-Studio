const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { app } = require('../src/app');

const request = (server, path) => new Promise((resolve, reject) => {
  const address = server.address();
  const request = http.request({ hostname: '127.0.0.1', port: address.port, path }, (response) => {
    let body = '';
    response.on('data', (chunk) => { body += chunk; });
    response.on('end', () => resolve({ statusCode: response.statusCode, body: JSON.parse(body) }));
  });
  request.on('error', reject);
  request.end();
});

test('GET /api/v1/health returns an API health response', async () => {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const response = await request(server, '/api/v1/health');
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, 'ok');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
