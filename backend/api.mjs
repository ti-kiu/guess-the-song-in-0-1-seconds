// The site's own backend: cloud run history, saved presets, entitlements,
// checkout and webhook endpoints, and the contact form storage. The platform
// kits mount first: lib/shipsite-auth.mjs owns every /api/auth/* route (it
// answers sign_in_ready:false while the owner's Google bridge is unbound),
// lib/shipsite-relay.mjs owns /api/pay/relay. Everything below is this site's,
// against the tables in migrations/.
import { handleShipsiteAuth } from "../lib/shipsite-auth.mjs";
import { handleGoogleAuth } from "./google-auth.mjs";
import { handleShipsiteRelay } from "../lib/shipsite-relay.mjs";

const PRO_PLANS = new Set(["adfree"]);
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
    `CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT NOT NULL)`,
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
  // Rate limit per visitor: the probe's x-shipsite-qa-visit id when it is
  // present, else the visitor's address — never the address alone.
  const visit = request.headers.get("x-shipsite-qa-visit");
  const subject = `contact:${visit ?? request.headers.get("cf-connecting-ip") ?? "unknown"}`;
  if (await rateLimit(env.DB, subject, 10)) return json({ error: "rate_limited" }, 429);
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = "msg_" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const payload = JSON.stringify({
    name: String(body.name ?? body["message-name"] ?? "").trim().slice(0, 200),
    email: email.slice(0, 320),
    message: message.slice(0, 10000),
    user_agent: (request.headers.get("user-agent") ?? "").slice(0, 300),
  });
  const fromPath = String(body.path ?? "/contact/");
  await env.DB.prepare(
    `INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)`,
  ).bind(id, fromPath.startsWith("/") ? fromPath.slice(0, 200) : "/contact/",
    payload, new Date().toISOString()).run();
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

// Which page the buyer came from: their ?return_to, else the Referer's path.
function keptPage(request) {
  const url = new URL(request.url);
  const asked = url.searchParams.get("return_to");
  if (asked && asked.startsWith("/") && !asked.startsWith("//")) return asked;
  try {
    const referer = new URL(request.headers.get("referer") ?? "x://invalid");
    if (referer.origin === url.origin && referer.pathname.startsWith("/")) {
      return referer.pathname + referer.search;
    }
  } catch { /* no usable referer */ }
  return "/";
}

// Same test the platform bridge makes: a browser navigation asks for HTML.
function wantsJson(request) {
  const dest = request.headers.get("sec-fetch-dest") ?? "";
  if (dest === "document" || dest === "iframe" || dest === "frame") return false;
  const accept = request.headers.get("accept") ?? "";
  return !accept.includes("text/html");
}

// One atomic idempotent grant, keyed by the Stripe session: whatever arrives
// first — the signed webhook or the buyer's return — grants once, and a retry
// of either never double-writes. A one-time purchase (Ad-Free) never expires,
// so its row carries no expires_at and no later grant can shorten it.
// yearly grant.
async function grantPurchase(db, { sub, plan, stripeEventId, stripeSessionId, amountUsd, customerId, subscriptionId }) {
  const existing = stripeSessionId
    ? await db.prepare(`SELECT id, status FROM orders WHERE stripe_session_id = ?`).bind(stripeSessionId).first()
    : null;
  if (existing?.status === "paid") return { granted: false, reason: "already_paid" };
  // Ad-Free is a one-time purchase: it never expires, so every grant gets null.
  const expires = null;
  await db.prepare(
    `INSERT INTO entitlements (user_id, plan, status, expires_at, stripe_event_id, stripe_customer_id, stripe_subscription_id)
     VALUES (?, ?, 'active', ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET plan = excluded.plan, status = 'active',
       expires_at = CASE WHEN entitlements.expires_at IS NULL THEN excluded.expires_at ELSE entitlements.expires_at END,
       stripe_event_id = excluded.stripe_event_id,
       stripe_customer_id = COALESCE(excluded.stripe_customer_id, entitlements.stripe_customer_id),
       stripe_subscription_id = COALESCE(excluded.stripe_subscription_id, entitlements.stripe_subscription_id)`,
  ).bind(sub, plan, expires, String(stripeEventId).slice(0, 200), customerId ?? null, subscriptionId ?? null).run();
  if (existing) {
    await db.prepare(`UPDATE orders SET status = 'paid', amount_usd = COALESCE(?, amount_usd) WHERE id = ?`)
      .bind(amountUsd ?? null, existing.id).run();
  } else {
    await db.prepare(`INSERT INTO orders (id, user_id, plan, amount_usd, status, stripe_session_id, created_at) VALUES (?, ?, ?, ?, 'paid', ?, ?)`)
      .bind(newId("order"), sub, plan, amountUsd ?? null, stripeSessionId ?? "", new Date().toISOString()).run();
  }
  return { granted: true };
}

// GET/POST /api/pay/checkout — the buy link's address. GET is what a page's
// data-shipsite-checkout anchor points at: a browser leaves at once (303 to
// the provider's hosted checkout); a script POSTs and reads the JSON answer.
// 503 payment_platform_not_connected until the owner connects the payment
// platform; a signed-out buy goes to the sign-in start route first, with the
// kept page as return-to.
async function handleCheckout(request, env) {
  const plan = request.method === "GET"
    ? new URL(request.url).searchParams.get("plan") ?? ""
    : String((await request.json().catch(() => ({})))?.plan ?? "");
  if (!PRO_PLANS.has(plan)) return json({ error: "bad_request" }, 400);
  const secretKey = env.STRIPE_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? "";
  const priceId = env.PAYMENT_PRICE_ADFREE;
  if (!secretKey || !priceId) {
    // A visitor who taps the buy link while no keys are bound gets the honest
    // page notice, not a raw JSON error; scripts keep the JSON answer.
    if (request.method === "GET" && !wantsJson(request)) {
      return Response.redirect(`${new URL(request.url).origin}/pricing/?checkout=not-connected`, 303);
    }
    return json({ error: "payment_platform_not_connected" }, 503);
  }
  const user = await sessionUser(request, env);
  if (request.method === "GET") {
    // A crawler probe: never a session, never a checkout_started event.
    if (/bot|crawl|spider|slurp|preview|monitor|headless/i.test(request.headers.get("user-agent") ?? "")) {
      return json({ error: "not_a_buyer" }, 403);
    }
    if (!user) {
      const start = new URL("/api/auth/google/start", new URL(request.url).origin);
      start.searchParams.set("return_to", `${keptPage(request)}?plan=${plan}`);
      return new Response(null, { status: 302, headers: { location: start.toString(), "cache-control": "no-store" } });
    }
  } else if (!user) {
    return json({ error: "unauthenticated" }, 401);
  }
  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const returnTo = keptPage(request);
  const form = new URLSearchParams({
    mode: "payment",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${returnTo}${returnTo.includes("?") ? "&" : "?"}checkout=cancelled`,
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
  // The opaque order is persisted before the buyer leaves for the provider.
  const orderId = newId("order");
  await env.DB?.prepare(
    `INSERT INTO orders (id, user_id, plan, amount_usd, status, stripe_session_id, return_to, mode, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
  ).bind(orderId, user.sub, plan, 6.99, String(data.id ?? "").slice(0, 200),
    returnTo.slice(0, 200), env.PAYMENT_SECRET_KEY?.startsWith("sk_live_") || env.STRIPE_SECRET_KEY?.startsWith("sk_live_") ? "live" : "test",
    new Date().toISOString()).run();
  if (request.method === "GET") {
    return new Response(null, { status: 303, headers: { location: data.url, "cache-control": "no-store" } });
  }
  return json({ checkout_url: data.url, order_id: orderId });
}

// GET /api/pay/return — the provider sends the buyer back here. The exact
// original checkout is retrieved server-side with the site's own key and must
// match this project, the saved tier and the saved order before anything is
// granted; then the buyer is sent back to the page they left.
async function handlePayReturn(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const url = new URL(request.url);
  const sessionId = (url.searchParams.get("session_id") ?? "").trim();
  if (!env.DB) return Response.redirect(`${url.origin}/pricing/?checkout=unavailable`, 303);
  if (!sessionId) return Response.redirect(`${url.origin}/pricing/?checkout=invalid`, 303);
  const secretKey = env.STRIPE_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? "";
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE stripe_session_id = ?`).bind(sessionId).first();
  const backPage = row?.return_to && String(row.return_to).startsWith("/") && !String(row.return_to).startsWith("//")
    ? String(row.return_to) : "/pricing/";
  const back = (state) => Response.redirect(
    `${url.origin}${backPage}${backPage.includes("?") ? "&" : "?"}checkout=${state}`, 303);
  if (!secretKey) return back("unavailable");
  if (row?.status === "paid") return back("success");
  if (!row) return back("unknown");
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { authorization: `Bearer ${secretKey}` },
  });
  const session = await response.json().catch(() => ({}));
  const settled = response.ok && session.payment_status === "paid"
    && (session.metadata?.shipsite_project_id ?? "") === (env.SHIPSITE_PROJECT_ID ?? "")
    && session.metadata?.plan === row.plan && PRO_PLANS.has(session.metadata?.plan ?? "")
    && (session.client_reference_id ?? "") === (row.user_id ?? "");
  if (!settled) return back("unverified");
  await grantPurchase(env.DB, {
    sub: row.user_id, plan: row.plan, stripeEventId: `return:${sessionId}`,
    stripeSessionId: sessionId,
    amountUsd: session.amount_total != null ? session.amount_total / 100 : null,
    customerId: session.customer ?? null,
    subscriptionId: session.subscription ?? null,
  });
  return back("success");
}

// GET /api/pay/portal — the signed-in buyer's billing portal; anyone the
// portal cannot resolve goes to the pricing page.
async function handlePayPortal(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const url = new URL(request.url);
  const secretKey = env.STRIPE_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? "";
  const user = await sessionUser(request, env);
  const ent = env.DB && user
    ? await env.DB.prepare(`SELECT stripe_customer_id FROM entitlements WHERE user_id = ?`).bind(user.sub).first()
    : null;
  const customerId = ent?.stripe_customer_id ?? "";
  if (!secretKey || !user || !customerId) return Response.redirect(`${url.origin}/pricing/?portal=unavailable`, 303);
  const form = new URLSearchParams({
    customer: customerId,
    return_url: `${url.origin}/pricing/?portal=done`,
  });
  const response = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${secretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.url) return Response.redirect(`${url.origin}/pricing/?portal=unavailable`, 303);
  return Response.redirect(data.url, 303);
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
    // Another project's checkout: acknowledge without any side effect.
    if (session.metadata?.shipsite_project_id && session.metadata.shipsite_project_id !== (env.SHIPSITE_PROJECT_ID ?? "")) {
      return json({ received: true });
    }
    const sub = session.client_reference_id ?? session.metadata?.user_sub ?? null;
    const plan = session.metadata?.plan ?? null;
    if (sub && plan && PRO_PLANS.has(plan)) {
      await grantPurchase(env.DB, {
        sub, plan,
        stripeEventId: String(event.id),
        stripeSessionId: session.id ?? null,
        amountUsd: session.amount_total != null ? session.amount_total / 100 : null,
        customerId: session.customer ?? null,
        subscriptionId: session.subscription ?? null,
      });
    }
  } else if (event.type === "customer.subscription.deleted") {
    const subId = event.data?.object?.id ?? null;
    if (subId) await env.DB.prepare(`UPDATE entitlements SET status = 'cancelled' WHERE stripe_subscription_id = ?`).bind(subId).run();
  }
  return json({ received: true });
}

// POST /api/_site/events — the site's own event kit, aggregate mode. One
// {name, path, props, sid} per call; sid is accepted but never retained, and
// identifiers (attempt_id, checkout references, emails) are stripped from
// props before the row is written.
const EVENT_NAME_RE = /^[a-z][a-z0-9_.]{1,79}$/;
const EVENT_PRIVATE_KEY_RE = /sid|attempt|checkout|order|session|email|token|user_sub|client_reference/i;

function aggregateProps(props) {
  if (!props || typeof props !== "object") return {};
  const clean = {};
  for (const [key, value] of Object.entries(props)) {
    if (EVENT_PRIVATE_KEY_RE.test(key)) continue;
    const type = typeof value;
    if (type === "string" || type === "number" || type === "boolean") {
      clean[key.slice(0, 60)] = type === "string" ? value.slice(0, 300) : value;
    }
    if (Object.keys(clean).length >= 24) break;
  }
  return clean;
}

async function handleSiteEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  const name = String(body?.name ?? "");
  if (!EVENT_NAME_RE.test(name)) return json({ error: "bad_request" }, 400);
  const rawPath = String(body?.path ?? "/");
  const path = rawPath.startsWith("/") ? rawPath.slice(0, 200) : "/";
  const props = aggregateProps(body?.props);
  if (!env.DB) return json({ ok: true, stored: false });
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (await rateLimit(env.DB, `events:${ip}`, 600)) return json({ error: "rate_limited" }, 429);
  await env.DB.prepare(
    `INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?, ?, ?, ?, ?)`,
  ).bind(newId("evt"), name, path, JSON.stringify(props).slice(0, 4000), new Date().toISOString()).run();
  return json({ ok: true, stored: true });
}

// GET /api/auth/me — the session the page reads. Signed out is a 200 with
// user: null, never an error.
async function handleAuthMe(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const user = await sessionUser(request, env);
  return json({ user: user ? { sub: user.sub, email: user.email } : null });
}

// GET /api/pay/plan — every caller gets 200 with their tier, its limits, what
// they have used of each, and the limits of every tier the pricing page names
// (the same numbers content/pricing.json states, so the page, /api/pay/plan
// and any later checkout all read from one contract).
const PLAN_LIMITS = {
  free: {
    price: "$0",
    amount_usd: 0,
    period: "free forever",
    ads: "Ads on every page",
    billing: "Nothing to pay",
    game_modes: "Daily challenge, K-pop, rap, artist runs — all included",
    account_needed: "No",
  },
  adfree: {
    price: "$6.99 once",
    amount_usd: 6.99,
    period: "one-time",
    ads: "No ads on any page, forever",
    billing: "One-time purchase",
    game_modes: "Daily challenge, K-pop, rap, artist runs — all included",
    account_needed: "No",
  },
};

async function handlePayPlan(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const user = await sessionUser(request, env);
  const ent = user ? await entitlement(env.DB, user.sub) : null;
  const active = Boolean(ent?.pro);
  const plan = active ? ent?.plan ?? "adfree" : "free";
  const limits = PLAN_LIMITS[plan] ?? PLAN_LIMITS.free;
  return json({
    paid: active,
    plan: active ? plan : "free",
    limits,
    used: {},
    plans: PLAN_LIMITS,
  });
}

// GET /api/pay/status — which keys this Worker charges with, and the ids it
// charges. Empty products means no payment keys are bound yet: paid actions
// stay off.
async function handlePayStatus(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const key = String(env.PAYMENT_SECRET_KEY ?? "");
  const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  const products = {};
  if (env.PAYMENT_PRICE_ADFREE) products.adfree = env.PAYMENT_PRICE_ADFREE;
  return json({
    keysBound: Boolean(key),
    mode: live ? "live" : "test",
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products,
  });
}

export async function handleApiRequest(request, env) {
  let path = new URL(request.url).pathname;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  try {
    if (path === "/api/auth/config" || path.startsWith("/api/auth/")) {
      // The owner's own Google client, when bound, serves the routes directly
      // (backend/google-auth.mjs); it returns null for every route while the
      // client is absent, so the bridge below still answers as before.
      const google = await handleGoogleAuth(request, env);
      if (google && path === "/api/auth/config" && google.status === 200) {
        const body = await google.json();
        // The contract's probe reads google_enabled; the bridge's own pages
        // read sign_in_ready. One truth, both names.
        return json({ ...body, google_enabled: Boolean(body.sign_in_ready) });
      }
      if (google) return google;
      const response = await handleShipsiteAuth(request, env, {});
      if (response && path === "/api/auth/config" && response.status === 200) {
        const body = await response.json();
        // The contract's probe reads google_enabled; the bridge's own pages
        // read sign_in_ready. One truth, both names.
        return json({ ...body, google_enabled: Boolean(body.sign_in_ready) });
      }
      if (response) return response;
      // The unified bridge serves the auth routes only once its secrets are
      // bound; until then the contract's config probe still answers (sign-in
      // off) instead of a 404 the page's account area would read as an error.
      if (path === "/api/auth/config") {
        const signInReady = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
        return json({ sign_in_ready: signInReady, email_link_ready: false, google_enabled: signInReady }, 200);
      }
      // The bridge serves start/callback/logout only once its secrets are
      // bound; until then a browser gets the bridge's own not-set-up redirect
      // and a script its 409, never a raw 404.
      if (path === "/api/auth/google/start" || path === "/api/auth/google/callback") {
        const origin = new URL(request.url).origin;
        if (wantsJson(request)) return json({ error: "google_auth_not_configured" }, 409);
        return Response.redirect(`${origin}/?sign_in=google_auth_not_configured`, 302);
      }
      if (path === "/api/auth/logout") return json({ ok: true });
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
      case "/api/auth/me": return await handleAuthMe(request, env);
      case "/api/pay/status": return await handlePayStatus(request, env);
      // The plan sells one one-time purchase, Ad-Free $6.99 (content/pricing.json):
      // plan facts, status, checkout, return, portal and webhook are wired and all
      // gated on the owner's payment keys — until they are bound a browser that
      // opens checkout is sent back to /pricing/?checkout=not-connected and a
      // script gets 503 payment_platform_not_connected.
      case "/api/pay/plan": return await handlePayPlan(request, env);
      case "/api/pay/checkout": return await handleCheckout(request, env);
      case "/api/pay/return": return await handlePayReturn(request, env);
      case "/api/pay/portal": return await handlePayPortal(request, env);
      case "/api/pay/webhook": return await handleWebhook(request, env);
      case "/api/_site/events":
        return await handleSiteEvents(request, env);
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
