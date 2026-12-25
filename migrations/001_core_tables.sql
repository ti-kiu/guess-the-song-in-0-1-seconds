-- 001_core_tables — the backend contract's core tables, verbatim.
CREATE TABLE users (id TEXT PRIMARY KEY, google_sub TEXT UNIQUE NOT NULL, email TEXT, created_at TEXT NOT NULL);
CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE entitlements (user_id TEXT PRIMARY KEY, plan TEXT, status TEXT, expires_at TEXT, stripe_event_id TEXT);
CREATE TABLE orders (id TEXT PRIMARY KEY, user_id TEXT, plan TEXT, amount_usd REAL, status TEXT, created_at TEXT NOT NULL);
