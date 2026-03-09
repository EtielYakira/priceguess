-- Add Google OAuth and tier system columns to users table
-- SQLite doesn't support UNIQUE in ALTER TABLE ADD COLUMN, use UNIQUE INDEX instead
ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN picture_url TEXT;
ALTER TABLE users ADD COLUMN rating_points INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE users ADD COLUMN tier TEXT NOT NULL DEFAULT 'bronze';
ALTER TABLE users ADD COLUMN wins INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN losses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN anon_player_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);
CREATE INDEX IF NOT EXISTS idx_users_rating ON users(rating_points DESC);
CREATE INDEX IF NOT EXISTS idx_users_anon_id ON users(anon_player_id);
