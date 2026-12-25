-- 004_contact_orders — the contact storage in the backend contract's exact
-- shape (id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT; id =
-- "msg_" + 16 hex), the order columns the checkout/return flows persist, and
-- the customer/subscription ids the portal and cancel paths need. The contact
-- table is rebuilt (it held no real messages) so the shape matches exactly.
DROP TABLE IF EXISTS shipsite_contact_messages;
CREATE TABLE shipsite_contact_messages (id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT NOT NULL);
ALTER TABLE orders ADD COLUMN stripe_session_id TEXT;
ALTER TABLE orders ADD COLUMN return_to TEXT;
ALTER TABLE orders ADD COLUMN mode TEXT;
ALTER TABLE entitlements ADD COLUMN stripe_customer_id TEXT;
ALTER TABLE entitlements ADD COLUMN stripe_subscription_id TEXT;
