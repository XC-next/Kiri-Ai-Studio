# Modular REST API

Starter backend API built with Node.js and Express.js. The code is organized by responsibility so that each feature can grow independently.

## Run locally

```bash
npm install
copy .env.example .env
npm run db:migrate
npm run dev
```

The API is available at `http://localhost:3000`.

Interactive Swagger documentation is available at `http://localhost:3000/api/docs` and the raw OpenAPI document is available at `http://localhost:3000/api/docs.json`.

## API conventions

- API prefix: `/api/v1`
- Successful response: `{ "success": true, "data": ... }`
- Error response: `{ "success": false, "message": "...", "details": [...] }`
- Protected endpoints use `Authorization: Bearer <token>`.
- `GET /health` can be used as a health check.

## Main endpoints

| Resource | Endpoints |
| --- | --- |
| Auth | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me` |
| Users | `GET /api/v1/users`, `GET /api/v1/users/:id`, `PATCH /api/v1/users/:id` |
| Posts | `GET /api/v1/posts`, `POST /api/v1/posts`, `GET/PATCH/DELETE /api/v1/posts/:id` |
| Comments | `GET/POST /api/v1/posts/:postId/comments`, `DELETE /api/v1/comments/:id` |
| Messages | `GET/POST /api/v1/messages`, `PATCH /api/v1/messages/:id/read` |
| Notifications | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read` |
| Files | `GET /api/v1/files`, `POST /api/v1/files/upload-url`, `POST /api/v1/files/:id/complete`, `GET /api/v1/files/:id/download-url`, `DELETE /api/v1/files/:id` |

## PostgreSQL setup

Set `DATABASE_URL` in `.env` before starting the server. For local PostgreSQL, a typical value is:

```env
DATABASE_URL=postgresql://api_user:password@localhost:5432/modular_rest_api
DB_SSL=false
```

Then apply the versioned migrations:

```bash
npm run db:migrate
```

The application uses a `pg` connection pool and parameterized queries. The migration creates users, posts, comments, messages, notifications, foreign keys, checks, and indexes. The server checks the database connection before listening. Never commit `.env` or database credentials.

## File storage

Files use an S3-compatible object storage provider. Configure `S3_BUCKET` and `S3_REGION` in `.env` (plus credentials when the provider does not use the default AWS credential chain), then run the migration again. The API returns a presigned upload URL; the client uploads directly to storage and calls the completion endpoint. PostgreSQL stores only file metadata and ownership.

Example client flow:

1. `POST /api/v1/files/upload-url` with `fileName`, `contentType`, and `sizeBytes`.
2. `PUT` the file bytes to the returned `uploadUrl` using the returned `Content-Type` header.
3. `POST /api/v1/files/:id/complete`.
4. Use `GET /api/v1/files/:id/download-url` when the file needs to be downloaded.

## Project structure

```text
src/
├── config/       # Environment, database adapter, CORS
├── controllers/  # HTTP request/response handling
├── middleware/   # Cross-cutting request concerns
├── models/       # Data access boundary
├── routes/       # HTTP route definitions
├── services/     # Business logic
├── utils/        # Shared helpers
├── validators/   # Request schemas
├── app.js
└── server.js
tests/
```
