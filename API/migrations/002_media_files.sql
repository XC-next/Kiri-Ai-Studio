CREATE TABLE IF NOT EXISTS media_files (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  original_name text NOT NULL CHECK (char_length(trim(original_name)) BETWEEN 1 AND 255),
  content_type text NOT NULL CHECK (char_length(trim(content_type)) BETWEEN 1 AND 255),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed', 'deleted')),
  etag text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS media_files_owner_created_idx
  ON media_files (owner_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS media_files_owner_ready_idx
  ON media_files (owner_id, created_at DESC, id DESC)
  WHERE status = 'ready';
