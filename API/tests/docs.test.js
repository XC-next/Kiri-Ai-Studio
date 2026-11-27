const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { app } = require('../src/app');

const request = (server, path) => new Promise((resolve, reject) => {
  const address = server.address();
  const request = http.request({ hostname: '127.0.0.1', port: address.port, path }, (response) => {
    let body = '';
    response.on('data', (chunk) => { body += chunk; });
    response.on('end', () => resolve({ statusCode: response.statusCode, body }));
  });
  request.on('error', reject);
  request.end();
});

test('GET /api/docs.json returns an OpenAPI document', async () => {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const response = await request(server, '/api/docs.json');
    const document = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(document.openapi, '3.0.3');
    assert.ok(document.paths['/auth/login']);
    assert.ok(document.paths['/posts']);
    assert.ok(document.paths['/files/upload-url']);

    const uiResponse = await request(server, '/api/docs/');
    assert.equal(uiResponse.statusCode, 200);
    assert.match(uiResponse.body, /swagger-ui/i);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
