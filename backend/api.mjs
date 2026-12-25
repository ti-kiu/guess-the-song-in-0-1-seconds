// The site's own backend: cloud run history, saved presets, entitlements,
// checkout and webhook endpoints, and the contact form storage. The platform
// kits mount first: lib/shipsite-auth.mjs owns every /api/auth/* route (it
// answers sign_in_ready:false while the owner's Google bridge is unbound),
// lib/shipsite-relay.mjs owns /api/pay/relay. Everything below is this site's,
// against the tables in migrations/.
import { handleShipsiteAuth } from "../lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "../lib/shipsite-relay.mjs";

const PRO_PLANS = new Set(["pro_yearly", "lifetime"]);
const tablesReady = new WeakSet();

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newId(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
}

function safeParse(text) {
  try { return JSON.parse(text); } catch { return null; }
}

// Platform tables the contract marks as existing (shipsite_contact_messages)
// plus this backend's own bookkeeping tables: ensured once per isolate rather
// than rebuilt in migrations.
async function ensureRuntimeTables(db) {
  if (tablesReady.has(db)) return;
  tablesReady.add(db);
  const statements = [
    `CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, email TEXT NOT NULL, message TEXT NOT NULL, path TEXT, user_agent TEXT, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS webhook_events (id TEXT PRIMARY KEY, type TEXT NOT NULL, received_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS shipsite_rate_events (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at TEXT NOT NULL)`,
  ];
  for (const sql of statements) {
    try { await db.prepare(sql).run(); } catch (error) { console.error(`ensure-table-failed:${error?.message ?? error}`); }
  }
}

// Fixed one-hour windows, one row per (subject, hour). Prune is best-effort.
async function rateLimit(db, subject, limit) {
  if (!db) return false;
  const bucket = `${subject}:${new Date().toISOString().slice(0, 13)}`;
  try {
    await db.prepare(
      `INSERT INTO shipsite_rate_events (bucket, count, expires_at) VALUES (?, 1, ?)
       ON CONFLICT (bucket) DO UPDATE SET count = shipsite_rate_events.count + 1`,
    ).bind(bucket, new Date(Date.now() + 2 * 3600 * 1000).toISOString()).run();
    const row = await db.prepare(`SELECT count FROM shipsite_rate_events WHERE bucket = ?`).bind(bucket).first();
    if ((row?.count ?? 0) > limit) return true;
    await db.prepare(`DELETE FROM shipsite_rate_events WHERE expires_at < ?`).bind(new Date().toISOString()).run();
    return false;
  } catch (error) {
    console.error(`rate-limit-failed:${error?.message ?? error}`);
    return false;
  }
}

// The signed-in user comes from the platform bridge's own session table
// (shipsite_sessions: cookie shipsite_session, token stored hashed).
async function sessionUser(request, env) {
  if (!env.DB) return null;
  const match = /(?:^|;\s*)shipsite_session=([A-Za-z0-9_.-]+)/.exec(request.headers.get("cookie") ?? "");
  if (!match) return null;
  try {
    const tokenHash = await sha256Hex(match[1]);
    const row = await env.DB.prepare(`SELECT * FROM shipsite_sessions WHERE token_hash = ?`).bind(tokenHash).first();
    if (!row?.user_sub) return null;
    const expiry = row.expires_at_ms ?? (row.expires_at ? Date.parse(row.expires_at) : 0);
    if (!expiry || expiry < Date.now()) return null;
    return { sub: String(row.user_sub), email: row.user_email ?? null };
  } catch (error) {
    console.error(`session-lookup-failed:${error?.message ?? error}`);
    return null;
  }
}

async function entitlement(db, sub) {
  if (!db) return { pro: false, plan: null, expires_at: null };
  const row = await db.prepare(`SELECT plan, status, expires_at FROM entitlements WHERE user_id = ?`).bind(sub).first();
  const active = Boolean(row) && (row.status ?? "active") === "active" && (!row.expires_at || Date.parse(row.expires_at) > Date.now());
  return { pro: active, plan: active ? row.plan ?? null : null, expires_at: active ? row.expires_at ?? null : null };
}

// POST /api/_site/contact — the contact form's storage (rate limited).
async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  const email = String(body["message-email"] ?? body.email ?? "").trim();
  const message = String(body["message-body"] ?? body.message ?? "").trim();
  if (!email || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "bad_request" }, 400);
  if (!env.DB) return json({ error: "db_missing" }, 503);
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (await rateLimit(env.DB, `contact:${ip}`, 10)) return json({ error: "rate_limited" }, 429);
  await env.DB.prepare(
    `INSERT INTO shipsite_contact_messages (id, email, message, path, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).bind(newId("msg"), email.slice(0, 320), message.slice(0, 10000), new URL(request.url).pathname,
    request.headers.get("user-agent") ?? "", new Date().toISOString()).run();
  return json({ ok: true });
}

// GET/POST /api/runs — cloud run history. Writing one is a Pro entitlement;
// client_run_id makes retries idempotent.
async function handleRuns(request, env) {
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "unauthenticated" }, 401);
  const db = env.DB;
  if (request.method === "GET") {
    const { results } = await db.prepare(
      `SELECT id, score, genre, created_at FROM runs WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`,
    ).bind(user.sub).all();
    return json({ runs: results ?? [] });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (await rateLimit(db, `runs:${user.sub}`, 60)) return json({ error: "rate_limited" }, 429);
  const granted = await entitlement(db, user.sub);
  if (!granted.pro) return json({ error: "pro_required" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  const clientRunId = String(body?.client_run_id ?? "").trim();
  const score = Number(body?.score);
  if (!clientRunId || !Number.isFinite(score)) return json({ error: "bad_request" }, 400);
  const existing = await db.prepare(`SELECT id FROM runs WHERE user_id = ? AND client_run_id = ?`).bind(user.sub, clientRunId).first();
  if (existing) return json({ id: existing.id });
  const runId = newId("run");
  await db.prepare(
    `INSERT INTO runs (id, user_id, client_run_id, score, genre, songs_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(runId, user.sub, clientRunId.slice(0, 120), Math.round(score),
    typeof body?.genre === "string" ? body.genre.slice(0, 80) : null,
    body?.songs ? JSON.stringify(body.songs).slice(0, 100000) : null,
    new Date().toISOString()).run();
  return json({ id: runId }, 201);
}

// GET/POST/DELETE /api/presets and /api/presets/:id — saved filter presets are
// a Pro entitlement.
async function handlePresets(request, env, presetId) {
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "unauthenticated" }, 401);
  const db = env.DB;
  if (request.method === "GET") {
    const { results } = await db.prepare(
      `SELECT id, name, filter_json FROM presets WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
    ).bind(user.sub).all();
    return json({ presets: (results ?? []).map((r) => ({ id: r.id, name: r.name, filter: safeParse(r.filter_json) })) });
  }
  if (request.method === "DELETE") {
    if (!presetId) return json({ error: "bad_request" }, 400);
    const row = await db.prepare(`SELECT id FROM presets WHERE id = ? AND user_id = ?`).bind(presetId, user.sub).first();
    if (!row) return json({ error: "not_found" }, 404);
    await db.prepare(`DELETE FROM presets WHERE id = ? AND user_id = ?`).bind(presetId, user.sub).run();
    return json({ ok: true });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (await rateLimit(db, `presets:${user.sub}`, 30)) return json({ error: "rate_limited" }, 429);
  const granted = await entitlement(db, user.sub);
  if (!granted.pro) return json({ error: "pro_required" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  const name = String(body?.name ?? "").trim();
  if (!name) return json({ error: "bad_request" }, 400);
  const created = newId("preset");
  await db.prepare(`INSERT INTO presets (id, user_id, name, filter_json, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(created, user.sub, name.slice(0, 120), JSON.stringify(body?.filter ?? {}).slice(0, 4000), new Date().toISOString()).run();
  return json({ id: created }, 201);
}

async function handleEntitlements(request, env) {
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "unauthenticated" }, 401);
  return json(await entitlement(env.DB, user.sub));
}

// POST /api/pay/checkout — 503 payment_platform_not_connected until the owner
// connects the payment platform in Connections; then a Stripe Checkout session.
async function handleCheckout(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  const plan = String(body?.plan ?? "");
  if (!PRO_PLANS.has(plan)) return json({ error: "bad_request" }, 400);
  const secretKey = env.STRIPE_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? "";
  const priceId = plan === "pro_yearly" ? env.PAYMENT_PRICE_PRO_YEARLY : env.PAYMENT_PRICE_LIFETIME;
  if (!secretKey || !priceId) return json({ error: "payment_platform_not_connected" }, 503);
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "unauthenticated" }, 401);
  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const form = new URLSearchParams({
    mode: plan === "pro_yearly" ? "subscription" : "payment",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    success_url: `${origin}/?checkout=success`,
    cancel_url: `${origin}/pricing/?checkout=cancelled`,
    client_reference_id: user.sub,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "metadata[plan]": plan,
  });
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${secretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.url) {
    console.error(`checkout-failed:${data?.error?.code ?? response.status}`);
    return json({ error: "checkout_failed" }, 502);
  }
  const orderId = newId("order");
  await env.DB?.prepare(`INSERT INTO orders (id, user_id, plan, amount_usd, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(orderId, user.sub, plan, plan === "pro_yearly" ? 19.99 : 29.99, "pending", new Date().toISOString()).run();
  return json({ checkout_url: data.url, order_id: orderId });
}

// POST /api/pay/webhook — Stripe signature verification, idempotent by event
// id; grants the entitlement on checkout.session.completed.
async function handleWebhook(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const raw = await request.text();
  const secret = env.STRIPE_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET ?? "";
  if (!secret) return json({ error: "invalid_signature" }, 400);
  const parts = Object.fromEntries((request.headers.get("stripe-signature") ?? "")
    .split(",").map((piece) => piece.split("=", 2)).filter((pair) => pair.length === 2));
  if (!parts.t || !parts.v1) return json({ error: "invalid_signature" }, 400);
  const expected = await hmacHex(secret, `${parts.t}.${raw}`);
  if (expected !== parts.v1) return json({ error: "invalid_signature" }, 400);
  const event = safeParse(raw);
  if (!event?.id) return json({ error: "invalid_signature" }, 400);
  const inserted = await env.DB.prepare(
    `INSERT OR IGNORE INTO webhook_events (id, type, received_at) VALUES (?, ?, ?)`,
  ).bind(String(event.id).slice(0, 200), String(event.type ?? "").slice(0, 120), new Date().toISOString()).run();
  if (!inserted.meta?.changes) return json({ received: true });
  if (event.type === "checkout.session.completed") {
    const session = event.data?.object ?? {};
    const sub = session.client_reference_id ?? session.metadata?.user_sub ?? null;
    const plan = session.metadata?.plan ?? null;
    if (sub && plan && PRO_PLANS.has(plan)) {
      const expires = plan === "pro_yearly" ? new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString() : null;
      await env.DB.prepare(
        `INSERT INTO entitlements (user_id, plan, status, expires_at, stripe_event_id) VALUES (?, ?, 'active', ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET plan = excluded.plan, status = 'active', expires_at = excluded.expires_at, stripe_event_id = excluded.stripe_event_id`,
      ).bind(sub, plan, expires, String(event.id).slice(0, 200)).run();
      if (session.id) {
        await env.DB.prepare(`INSERT INTO orders (id, user_id, plan, amount_usd, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
          .bind(newId("order"), sub, plan, session.amount_total != null ? session.amount_total / 100 : null, "paid", new Date().toISOString()).run();
      }
    }
  } else if (event.type === "customer.subscription.deleted") {
    const subId = event.data?.object?.id ?? null;
    if (subId) await env.DB.prepare(`UPDATE entitlements SET status = 'cancelled' WHERE plan = 'pro_yearly' AND stripe_event_id = ?`).bind(subId).run();
  }
  return json({ received: true });
}

export async function handleApiRequest(request, env) {
  let path = new URL(request.url).pathname;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  try {
    if (path === "/api/auth/config" || path.startsWith("/api/auth/")) {
      const response = await handleShipsiteAuth(request, env, {});
      if (response && path === "/api/auth/config" && response.status === 200) {
        const body = await response.json();
        // The contract's probe reads google_enabled; the bridge's own pages
        // read sign_in_ready. One truth, both names.
        return json({ ...body, google_enabled: Boolean(body.sign_in_ready) });
      }
      if (response) return response;
    }
    if (path === "/api/pay/relay") {
      const relay = await handleShipsiteRelay(request, env, {});
      if (relay) return relay;
    }
    if (env.DB) await ensureRuntimeTables(env.DB);
    switch (path) {
      case "/api/runs": return await handleRuns(request, env);
      case "/api/presets": return await handlePresets(request, env, null);
      case "/api/me/entitlements": return await handleEntitlements(request, env);
      case "/api/pay/checkout": return await handleCheckout(request, env);
      case "/api/pay/webhook": return await handleWebhook(request, env);
      case "/api/_site/contact": return await handleContact(request, env);
      default:
        if (path.startsWith("/api/presets/")) {
          return await handlePresets(request, env, decodeURIComponent(path.slice("/api/presets/".length)));
        }
        return json({ error: "not_found" }, 404);
    }
  } catch (error) {
    console.error(`api-error:${path}:${error?.message ?? error}`);
    return json({ error: "internal_error" }, 500);
  }
}
