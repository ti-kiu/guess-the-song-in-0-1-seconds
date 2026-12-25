-- Aggregate product analytics for the site's own event kit (/api/_site/events).
-- Aggregate mode: no sid, no attempt_id, no checkout references are retained.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  props TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_time
  ON shipsite_events (name, created_at);
