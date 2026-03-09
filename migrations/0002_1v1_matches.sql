-- 1v1 match history for leaderboards and stats
CREATE TABLE IF NOT EXISTS match_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  room_type TEXT NOT NULL CHECK(room_type IN ('friend', 'random')),
  challenge_id INTEGER NOT NULL,
  player1_id TEXT NOT NULL,
  player1_name TEXT,
  player1_attempts INTEGER NOT NULL,
  player1_closest_pct REAL,
  player2_id TEXT NOT NULL,
  player2_name TEXT,
  player2_is_bot INTEGER NOT NULL DEFAULT 0,
  player2_attempts INTEGER NOT NULL,
  player2_closest_pct REAL,
  winner_id TEXT,
  win_reason TEXT CHECK(win_reason IN ('correct', 'closest', 'opponent_exhausted', 'opponent_disconnected')),
  duration_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_match_history_player1 ON match_history(player1_id);
CREATE INDEX IF NOT EXISTS idx_match_history_player2 ON match_history(player2_id);
