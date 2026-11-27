const mapUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  passwordHash: row.password_hash,
  bio: row.bio,
  role: row.role,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapPost = (row) => ({
  id: row.id,
  authorId: row.author_id,
  title: row.title,
  content: row.content,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapComment = (row) => ({
  id: row.id,
  postId: row.post_id,
  authorId: row.author_id,
  content: row.content,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapMessage = (row) => ({
  id: row.id,
  senderId: row.sender_id,
  recipientId: row.recipient_id,
  content: row.content,
  readAt: row.read_at,
  createdAt: row.created_at,
});

const mapNotification = (row) => ({
  id: row.id,
  userId: row.user_id,
  type: row.type,
  message: row.message,
  readAt: row.read_at,
  createdAt: row.created_at,
});

const mapMediaFile = (row) => ({
  id: row.id,
  ownerId: row.owner_id,
  objectKey: row.object_key,
  originalName: row.original_name,
  contentType: row.content_type,
  sizeBytes: Number(row.size_bytes),
  status: row.status,
  etag: row.etag,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

module.exports = { mapUser, mapPost, mapComment, mapMessage, mapNotification, mapMediaFile };
