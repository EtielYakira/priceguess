-- Allow multiple items per day instead of one
-- Drop the UNIQUE constraint on challenge_date by recreating the table
-- SQLite doesn't support DROP CONSTRAINT, so we recreate

-- Step 1: Create new table without the UNIQUE(challenge_date) constraint
CREATE TABLE daily_challenges_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  challenge_date TEXT NOT NULL,
  item_code TEXT NOT NULL,
  item_name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  unit TEXT,
  target_price REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Step 2: Copy existing data
INSERT INTO daily_challenges_new (id, challenge_date, item_code, item_name, description, image_url, unit, target_price, created_at)
  SELECT id, challenge_date, item_code, item_name, description, image_url, unit, target_price, created_at
  FROM daily_challenges;

-- Step 3: Drop old table and rename
DROP TABLE daily_challenges;
ALTER TABLE daily_challenges_new RENAME TO daily_challenges;

-- Step 4: Add indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_challenges_date ON daily_challenges(challenge_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_challenges_date_item ON daily_challenges(challenge_date, item_code);
