CREATE TABLE IF NOT EXISTS now_snapshots (
  source TEXT PRIMARY KEY,
  scheduled INTEGER NOT NULL,
  value TEXT NOT NULL
);
