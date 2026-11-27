const { env } = require('../config/environment');

const idParameter = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

const authSecurity = [{ bearerAuth: [] }];

const response = (description, schema, status = '200') => ({
  [status]: {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Success' },
            data: schema,
          },
        },
      },
    },
  },
});

const errorResponse = (description) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
});

const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Modular REST API',
    version: '1.0.0',
    description: 'Versioned REST API for authentication, users, posts, comments, messages, and notifications.',
  },
  servers: [
    { url: `http://localhost:${env.port}/api/v1`, description: 'Local development' },
  ],
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Users' },
    { name: 'Posts' },
    { name: 'Comments' },
    { name: 'Messages' },
    { name: 'Notifications' },
    { name: 'Files' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Sok Dara' },
          email: { type: 'string', format: 'email', example: 'dara@example.com' },
          bio: { type: 'string', example: 'Backend developer' },
          role: { type: 'string', enum: ['user', 'admin'], example: 'user' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      RegisterRequest: {
        type: 'object', required: ['name', 'email', 'password'],
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 80 },
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8, maxLength: 128 },
        },
      },
      LoginRequest: {
        type: 'object', required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string' },
        },
      },
      AuthData: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/User' },
          token: { type: 'string' },
        },
      },
      Post: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          authorId: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          content: { type: 'string' },
          author: { $ref: '#/components/schemas/User' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Comment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          postId: { type: 'string', format: 'uuid' },
          authorId: { type: 'string', format: 'uuid' },
          content: { type: 'string' },
          author: { $ref: '#/components/schemas/User' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Message: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          senderId: { type: 'string', format: 'uuid' },
          recipientId: { type: 'string', format: 'uuid' },
          content: { type: 'string' },
          readAt: { type: 'string', format: 'date-time', nullable: true },
          sender: { $ref: '#/components/schemas/User' },
          recipient: { $ref: '#/components/schemas/User' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          userId: { type: 'string', format: 'uuid' },
          type: { type: 'string' },
          message: { type: 'string' },
          readAt: { type: 'string', format: 'date-time', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      MediaFile: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          ownerId: { type: 'string', format: 'uuid' },
          originalName: { type: 'string', example: 'holiday.jpg' },
          contentType: { type: 'string', example: 'image/jpeg' },
          sizeBytes: { type: 'integer', format: 'int64', example: 1048576 },
          status: { type: 'string', enum: ['pending', 'ready', 'failed', 'deleted'] },
          etag: { type: 'string', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      UploadRequest: {
        type: 'object', required: ['fileName', 'contentType', 'sizeBytes'],
        properties: {
          fileName: { type: 'string', example: 'holiday.jpg' },
          contentType: { type: 'string', example: 'image/jpeg' },
          sizeBytes: { type: 'integer', format: 'int64', example: 1048576 },
        },
      },
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          details: { type: 'array', items: { type: 'object' } },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'], summary: 'Check API health',
        responses: response('API is healthy', { type: 'object', properties: { status: { type: 'string', example: 'ok' }, timestamp: { type: 'string', format: 'date-time' } } }),
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Register a user', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterRequest' } } } },
        responses: { ...response('Registration successful', { $ref: '#/components/schemas/AuthData' }, '201'), '400': errorResponse('Validation failed'), '409': errorResponse('Email already registered') },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Log in', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } } },
        responses: { ...response('Login successful', { $ref: '#/components/schemas/AuthData' }), '401': errorResponse('Invalid credentials') },
      },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: 'Get current user', security: authSecurity, responses: response('Current user', { $ref: '#/components/schemas/User' }) },
    },
    '/users': {
      get: { tags: ['Users'], summary: 'List users', security: authSecurity, parameters: [{ name: 'search', in: 'query', schema: { type: 'string' } }], responses: response('Users', { type: 'array', items: { $ref: '#/components/schemas/User' } }) },
    },
    '/users/{id}': {
      get: { tags: ['Users'], summary: 'Get a user', security: authSecurity, parameters: [idParameter], responses: response('User', { $ref: '#/components/schemas/User' }) },
      patch: { tags: ['Users'], summary: 'Update profile', security: authSecurity, parameters: [idParameter], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, bio: { type: 'string' } } } } } }, responses: response('Updated user', { $ref: '#/components/schemas/User' }) },
      delete: { tags: ['Users'], summary: 'Delete user', security: authSecurity, parameters: [idParameter], responses: response('Deleted', { type: 'null' }) },
    },
    '/posts': {
      get: { tags: ['Posts'], summary: 'List posts', parameters: [{ name: 'authorId', in: 'query', schema: { type: 'string', format: 'uuid' } }], responses: response('Posts', { type: 'array', items: { $ref: '#/components/schemas/Post' } }) },
      post: { tags: ['Posts'], summary: 'Create post', security: authSecurity, requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['title', 'content'], properties: { title: { type: 'string' }, content: { type: 'string' } } } } } }, responses: response('Created post', { $ref: '#/components/schemas/Post' }, '201') },
    },
    '/posts/{id}': {
      get: { tags: ['Posts'], summary: 'Get post', parameters: [idParameter], responses: response('Post', { $ref: '#/components/schemas/Post' }) },
      patch: { tags: ['Posts'], summary: 'Update own post', security: authSecurity, parameters: [idParameter], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { title: { type: 'string' }, content: { type: 'string' } } } } } }, responses: response('Updated post', { $ref: '#/components/schemas/Post' }) },
      delete: { tags: ['Posts'], summary: 'Delete own post', security: authSecurity, parameters: [idParameter], responses: response('Deleted', { type: 'null' }) },
    },
    '/posts/{postId}/comments': {
      get: { tags: ['Comments'], summary: 'List comments', parameters: [{ name: 'postId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: response('Comments', { type: 'array', items: { $ref: '#/components/schemas/Comment' } }) },
      post: { tags: ['Comments'], summary: 'Create comment', security: authSecurity, parameters: [{ name: 'postId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['content'], properties: { content: { type: 'string' } } } } } }, responses: response('Created comment', { $ref: '#/components/schemas/Comment' }, '201') },
    },
    '/comments/{id}': {
      delete: { tags: ['Comments'], summary: 'Delete own comment', security: authSecurity, parameters: [idParameter], responses: response('Deleted', { type: 'null' }) },
    },
    '/messages': {
      get: { tags: ['Messages'], summary: 'List current user messages', security: authSecurity, responses: response('Messages', { type: 'array', items: { $ref: '#/components/schemas/Message' } }) },
      post: { tags: ['Messages'], summary: 'Send a message', security: authSecurity, requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['recipientId', 'content'], properties: { recipientId: { type: 'string', format: 'uuid' }, content: { type: 'string' } } } } } }, responses: response('Message sent', { $ref: '#/components/schemas/Message' }, '201') },
    },
    '/messages/{id}/read': {
      patch: { tags: ['Messages'], summary: 'Mark message as read', security: authSecurity, parameters: [idParameter], responses: response('Read message', { $ref: '#/components/schemas/Message' }) },
    },
    '/notifications': {
      get: { tags: ['Notifications'], summary: 'List notifications', security: authSecurity, responses: response('Notifications', { type: 'array', items: { $ref: '#/components/schemas/Notification' } }) },
    },
    '/notifications/{id}/read': {
      patch: { tags: ['Notifications'], summary: 'Mark notification as read', security: authSecurity, parameters: [idParameter], responses: response('Read notification', { $ref: '#/components/schemas/Notification' }) },
    },
    '/files': {
      get: { tags: ['Files'], summary: 'List current user files', security: authSecurity, responses: response('Files', { type: 'array', items: { $ref: '#/components/schemas/MediaFile' } }) },
    },
    '/files/upload-url': {
      post: {
        tags: ['Files'], summary: 'Create a presigned upload URL', security: authSecurity,
        description: 'After receiving the URL, upload the bytes directly to object storage with the returned Content-Type header, then call the complete endpoint.',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UploadRequest' } } } },
        responses: response('Upload URL created', { type: 'object', properties: { file: { $ref: '#/components/schemas/MediaFile' }, uploadUrl: { type: 'string', format: 'uri' }, expiresIn: { type: 'integer' }, requiredHeaders: { type: 'object' } } }, '201'),
      },
    },
    '/files/{id}/complete': {
      post: { tags: ['Files'], summary: 'Finalize an upload', security: authSecurity, parameters: [idParameter], responses: response('Upload completed', { $ref: '#/components/schemas/MediaFile' }) },
    },
    '/files/{id}/download-url': {
      get: { tags: ['Files'], summary: 'Create a presigned download URL', security: authSecurity, parameters: [idParameter], responses: response('Download URL', { type: 'object', properties: { file: { $ref: '#/components/schemas/MediaFile' }, downloadUrl: { type: 'string', format: 'uri' }, expiresIn: { type: 'integer' } } }) },
    },
    '/files/{id}': {
      delete: { tags: ['Files'], summary: 'Delete a file', security: authSecurity, parameters: [idParameter], responses: response('Deleted', { type: 'null' }) },
    },
  },
};

module.exports = openapi;
