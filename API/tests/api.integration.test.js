const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { app } = require('../src/app');
const { env } = require('../src/config/environment');
const { query, closeDatabase } = require('../src/config/database');

const integrationTest = env.databaseUrl ? test : test.skip;

const request = async (server, path, options = {}) => {
  const address = server.address();
  const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers };
  const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const body = await response.json();
  return { status: response.status, body };
};

const authHeaders = (token) => ({ authorization: `Bearer ${token}` });

integrationTest('core API flow persists users and related resources in PostgreSQL', async () => {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const testUsers = [];
  const password = 'IntegrationPassword123!';
  const suffix = crypto.randomUUID();
  const firstEmail = `integration-first-${suffix}@example.com`;
  const secondEmail = `integration-second-${suffix}@example.com`;

  try {
    const firstRegistration = await request(server, '/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Integration First', email: firstEmail, password },
    });
    assert.equal(firstRegistration.status, 201);
    assert.equal(firstRegistration.body.success, true);
    testUsers.push(firstRegistration.body.data.user.id);

    const secondRegistration = await request(server, '/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Integration Second', email: secondEmail, password },
    });
    assert.equal(secondRegistration.status, 201);
    testUsers.push(secondRegistration.body.data.user.id);

    const login = await request(server, '/api/v1/auth/login', {
      method: 'POST',
      body: { email: firstEmail, password },
    });
    assert.equal(login.status, 200);
    const firstToken = login.body.data.token;
    const secondToken = secondRegistration.body.data.token;

    const me = await request(server, '/api/v1/auth/me', {
      headers: authHeaders(firstToken),
    });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.email, firstEmail);

    const post = await request(server, '/api/v1/posts', {
      method: 'POST',
      headers: authHeaders(firstToken),
      body: { title: 'Integration post', content: 'Persisted through PostgreSQL.' },
    });
    assert.equal(post.status, 201);
    const postId = post.body.data.id;

    const posts = await request(server, '/api/v1/posts');
    assert.equal(posts.status, 200);
    assert.ok(posts.body.data.some((item) => item.id === postId));

    const comment = await request(server, `/api/v1/posts/${postId}/comments`, {
      method: 'POST',
      headers: authHeaders(secondToken),
      body: { content: 'Integration comment' },
    });
    assert.equal(comment.status, 201);

    const comments = await request(server, `/api/v1/posts/${postId}/comments`);
    assert.equal(comments.status, 200);
    assert.equal(comments.body.data.length, 1);

    const message = await request(server, '/api/v1/messages', {
      method: 'POST',
      headers: authHeaders(firstToken),
      body: { recipientId: testUsers[1], content: 'Integration message' },
    });
    assert.equal(message.status, 201);
    const messageId = message.body.data.id;

    const messages = await request(server, '/api/v1/messages', {
      headers: authHeaders(secondToken),
    });
    assert.equal(messages.status, 200);
    assert.ok(messages.body.data.some((item) => item.id === messageId));

    const markRead = await request(server, `/api/v1/messages/${messageId}/read`, {
      method: 'PATCH',
      headers: authHeaders(secondToken),
    });
    assert.equal(markRead.status, 200);
    assert.ok(markRead.body.data.readAt);
  } finally {
    try {
      if (testUsers.length > 0) {
        await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [testUsers]);
      }
    } finally {
      await closeDatabase();
      await new Promise((resolve) => server.close(resolve));
    }
  }
});
