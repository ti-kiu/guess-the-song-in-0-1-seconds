-- 002_runs_presets — the backend contract's game tables, verbatim.
CREATE TABLE runs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, client_run_id TEXT NOT NULL, score INTEGER NOT NULL, genre TEXT, songs_json TEXT, created_at TEXT NOT NULL);
CREATE INDEX idx_runs_user ON runs(user_id, created_at);
CREATE UNIQUE INDEX uniq_runs_client ON runs(user_id, client_run_id);
CREATE TABLE presets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, filter_json TEXT, created_at TEXT NOT NULL);
CREATE INDEX idx_presets_user ON presets(user_id);
