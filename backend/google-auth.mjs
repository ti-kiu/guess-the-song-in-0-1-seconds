// The site's own Google sign-in, direct on the owner's client: when
// GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are bound on this Worker it serves
// /api/auth/config, /api/auth/google/start, /api/auth/google/callback,
// /api/auth/logout and /api/auth/me itself — no broker in between. When they
// are absent it returns null for every route so the platform bridge (or the
// not-connected fallback in backend/api.mjs) answers as before, so nothing
// changes until the owner saves the client.
//
// Accounts and sessions live in this site's D1, in the same tables and with
// the same cookie names the platform kit uses (shipsite_auth_identities,
// shipsite_sessions, cookie shipsite_session with the token stored hashed), so
// backend/api.mjs's sessionUser and the entitlement lookups keep working
// unchanged either way.

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const ATTEMPT_COOKIE = "shipsite_oauth_attempts";
const MAX_ATTEMPTS_PER_COOKIE = 6;
const ATTEMPT_TTL_MS = 600_000;
const SESSION_TTL_SEC = 30 * 24 * 3600;
const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function randomHex(bytes = 32) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = 32) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  let s = "";
  for (const x of b) s += x.toString(36).padStart(2, "0");
  return s.slice(0, 43).replace(/[^A-Za-z0-9_-]/g, "a");
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookieValues(request, name) {
  const header = request.headers.get("cookie") ?? "";
  const values = [];
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    try { values.push(decodeURIComponent(part.slice(eq + 1).trim())); } catch { values.push(part.slice(eq + 1).trim()); }
  }
  return values;
}

function wantsJson(request) {
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("application/json") && !accept.includes("text/html");
}

// A return-to must stay on this site: only a path on this origin is kept.
function safeSiteDestination(raw, origin) {
  const fallback = `${origin}/`;
  if (!raw || typeof raw !== "string") return fallback;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return fallback;
    if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
}

// Same tables and shape the platform kit uses, ensured here because the kit
// only builds them once its own broker is bound (it never is on this site).
const tablesReady = new WeakSet();
async function ensureTables(db) {
  if (!db || tablesReady.has(db)) return;
  tablesReady.add(db);
  const statements = [
    `CREATE TABLE IF NOT EXISTS shipsite_auth_attempts (
       state_hash TEXT PRIMARY KEY,
       proof_hash TEXT,
       return_to TEXT,
       expires_at_ms INTEGER,
       used_at_ms INTEGER)`,
    `CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
       sub TEXT PRIMARY KEY,
       email TEXT,
       user_sub TEXT,
       name TEXT,
       picture TEXT,
       created_at_ms INTEGER,
       updated_at_ms INTEGER)`,
    `CREATE INDEX IF NOT EXISTS idx_auth_identities_email ON shipsite_auth_identities (email)`,
    `CREATE TABLE IF NOT EXISTS shipsite_sessions (
       id TEXT PRIMARY KEY,
       token_hash TEXT,
       user_sub TEXT,
       user_email TEXT,
       expires_at TEXT)`,
  ];
  for (const sql of statements) {
    try { await db.prepare(sql).run(); } catch (error) { console.error(`google-auth-table-failed:${error?.message ?? error}`); }
  }
}

function googleConfig(env) {
  const id = String(env.GOOGLE_CLIENT_ID ?? "").trim();
  const secret = String(env.GOOGLE_CLIENT_SECRET ?? "").trim();
  if (!id || !secret) return null;
  return { clientId: id, clientSecret: secret };
}

function attemptCookieHeader(request, entries) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  if (!entries.length) return `${ATTEMPT_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  const value = entries.map((e) => `${e.state}.${e.nonce}`).join("~");
  return `${ATTEMPT_COOKIE}=${encodeURIComponent(value)}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ATTEMPT_TTL_MS / 1000)}${secure}`;
}

function parseAttemptCookie(request) {
  const raw = readCookieValues(request, ATTEMPT_COOKIE)[0] || "";
  const entries = [];
  for (const pair of raw.split("~")) {
    const dot = pair.indexOf(".");
    if (dot === -1) continue;
    const state = pair.slice(0, dot);
    const nonce = pair.slice(dot + 1);
    if (state && nonce) entries.push({ state, nonce });
  }
  return entries.slice(-MAX_ATTEMPTS_PER_COOKIE);
}

function sessionCookieHeaders(request, token, maxAgeSec = SESSION_TTL_SEC) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const base = "Path=/; HttpOnly; SameSite=Lax";
  return [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${base}; Max-Age=${maxAgeSec}${secure}`,
    `${HINT_COOKIE}=${token ? "1" : ""}; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`,
  ];
}

async function handleStart(request, env) {
  const config = googleConfig(env);
  if (!config) return null;
  const url = new URL(request.url);
  const origin = url.origin;
  if (env.DB) await ensureTables(env.DB);
  const destination = safeSiteDestination(
    url.searchParams.get("returnTo") ?? url.searchParams.get("return_to") ?? url.searchParams.get("return"),
    origin,
  );
  const state = randomHex(32);
  const nonce = randomToken(32); // the proof: lives only in the D1 row and the attempt cookie
  if (env.DB) {
    await env.DB.prepare(
      `INSERT INTO shipsite_auth_attempts (state_hash, proof_hash, return_to, expires_at_ms)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (state_hash) DO UPDATE SET proof_hash=excluded.proof_hash, return_to=excluded.return_to, expires_at_ms=excluded.expires_at_ms, used_at_ms=NULL`,
    ).bind(await sha256Hex(state), await sha256Hex(nonce), destination, Date.now() + ATTEMPT_TTL_MS).run();
    await env.DB.prepare("DELETE FROM shipsite_auth_attempts WHERE expires_at_ms<?")
      .bind(Date.now() - ATTEMPT_TTL_MS).run().catch(() => {});
  }
  const entries = parseAttemptCookie(request).filter((e) => e.state !== state);
  entries.push({ state, nonce });
  const authorize = new URL(GOOGLE_AUTH_ENDPOINT);
  authorize.searchParams.set("client_id", config.clientId);
  authorize.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email profile");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("nonce", nonce);
  if (wantsJson(request)) return json({ url: authorize.toString() }, 200);
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": attemptCookieHeader(request, entries),
    },
  });
}

function b64urlJson(part) {
  const pad = part.length % 4 === 0 ? "" : "=".repeat(4 - (part.length % 4));
  return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/") + pad));
}

// Identity comes from Google's OpenID userinfo endpoint with the bearer token
// minted by the server-side code exchange (never a token the visitor supplied).
// The id_token's iss/aud/exp/nonce claims are checked by parsing its payload;
// the whole response is bound to us by the TLS exchange with our client secret.
async function verifyIdToken(env, accessToken, idToken, expectedNonceHash) {
  const config = googleConfig(env);
  if (!config || typeof accessToken !== "string" || !accessToken) return null;
  if (typeof idToken === "string") {
    const parts = idToken.split(".");
    if (parts.length === 3) {
      let claims = null;
      try {
        claims = b64urlJson(parts[1]);
      } catch {
        claims = null;
      }
      if (claims) {
        const now = Math.floor(Date.now() / 1000);
        const issuerOk = claims.iss === "accounts.google.com" || claims.iss === "https://accounts.google.com";
        if (!issuerOk) return null;
        if (claims.aud !== config.clientId) return null;
        if (!claims.exp || claims.exp < now - 60) return null;
        if (expectedNonceHash && claims.nonce && (await sha256Hex(claims.nonce)) !== expectedNonceHash) return null;
      }
    }
  }
  const res = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const profile = await res.json().catch(() => null);
  if (!profile?.sub) return null;
  return {
    sub: String(profile.sub ?? ""),
    email: typeof profile.email === "string" && profile.email_verified !== false ? profile.email : null,
    name: typeof profile.name === "string" ? profile.name : null,
    picture: typeof profile.picture === "string" ? profile.picture : null,
  };
}

// One D1 user per visitor: the same Google sub maps to the same user_sub; an
// address already signed in on another sub keeps its user_sub.
async function stableUserSub(db, identity) {
  const sub = identity.sub;
  const email = identity.email;
  const existingBySub = sub
    ? await db.prepare("SELECT user_sub FROM shipsite_auth_identities WHERE sub=? LIMIT 1").bind(sub).first()
    : null;
  if (existingBySub?.user_sub) return String(existingBySub.user_sub);
  const existingByEmail = email
    ? await db.prepare("SELECT user_sub FROM shipsite_auth_identities WHERE email=? LIMIT 1").bind(email).first()
    : null;
  const userSub = existingByEmail?.user_sub ? String(existingByEmail.user_sub) : (sub || randomHex(16));
  const now = Date.now();
  await db.prepare(
    `INSERT INTO shipsite_auth_identities (sub, email, user_sub, name, picture, created_at_ms, updated_at_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (sub) DO UPDATE SET email=excluded.email, user_sub=excluded.user_sub, name=excluded.name, picture=excluded.picture, updated_at_ms=excluded.updated_at_ms`,
  ).bind(sub, email, userSub, identity.name, identity.picture, now, now).run();
  return userSub;
}

async function handleCallback(request, env) {
  const config = googleConfig(env);
  if (!config) return null;
  const url = new URL(request.url);
  const origin = url.origin;
  const error = url.searchParams.get("error") || "";
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  if (env.DB) await ensureTables(env.DB);

  const consumeAttempt = async () => {
    if (!env.DB || !state) return null;
    const row = await env.DB.prepare(
      "SELECT proof_hash, return_to FROM shipsite_auth_attempts WHERE state_hash=? AND used_at_ms IS NULL AND expires_at_ms>?",
    ).bind(await sha256Hex(state), Date.now()).first();
    if (!row) return null;
    const entry = parseAttemptCookie(request).find((e) => e.state === state);
    if (!entry || (await sha256Hex(entry.nonce)) !== row.proof_hash) return null;
    const changed = await env.DB.prepare(
      "UPDATE shipsite_auth_attempts SET used_at_ms=? WHERE state_hash=? AND used_at_ms IS NULL AND expires_at_ms>?",
    ).bind(Date.now(), await sha256Hex(state), Date.now()).run();
    if (Number(changed?.meta?.changes ?? 0) !== 1) return null;
    return row;
  };
  const remainingCookie = (consumedState) =>
    attemptCookieHeader(request, parseAttemptCookie(request).filter((e) => e.state !== consumedState));

  const fail = (code_, httpStatus) => {
    if (wantsJson(request)) return json({ error: code_ }, httpStatus);
    const target = new URL(origin + "/");
    target.searchParams.set("sign_in", code_);
    return new Response(null, { status: 302, headers: { Location: target.toString(), "Cache-Control": "no-store" } });
  };

  if (error && !code) {
    const row = await consumeAttempt();
    const target = row ? new URL(row.return_to) : new URL(origin + "/");
    target.searchParams.set("sign_in_error", "google_login_cancelled");
    const headers = new Headers({ Location: target.toString(), "Cache-Control": "no-store" });
    headers.append("Set-Cookie", remainingCookie(state));
    return new Response(null, { status: 302, headers });
  }

  const row = await consumeAttempt();
  if (!row) return fail("state_invalid_expired_or_used", 400);

  let tokenData = null;
  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }).toString(),
    });
    tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok) tokenData = null;
  } catch {
    tokenData = null;
  }
  if (!tokenData?.id_token) return fail("token_exchange_failed", 503);

  const identity = await verifyIdToken(env, tokenData.access_token, tokenData.id_token, row.proof_hash).catch(() => null);
  if (!identity?.sub) return fail("id_token_invalid", 400);

  let destination = safeSiteDestination(row.return_to, origin);
  if (new URL(destination).origin !== origin) destination = origin + "/";

  const userSub = await stableUserSub(env.DB, identity);
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SEC * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(id, tokenHash, userSub, identity.email, expiresAt).run();

  const headers = new Headers({ Location: destination, "Cache-Control": "no-store", Pragma: "no-cache" });
  for (const cookie of sessionCookieHeaders(request, token)) headers.append("Set-Cookie", cookie);
  headers.append("Set-Cookie", remainingCookie(state));
  return new Response(null, { status: 302, headers });
}

// GET /api/auth/me — the kit's contract: 401 with signedIn:false signed out,
// profile, plan and subscription signed in.
async function handleMe(request, env) {
  const token = readCookieValues(request, SESSION_COOKIE)[0] || "";
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token) || !env.DB) return json({ signedIn: false }, 401);
  try {
    const tokenHash = await sha256Hex(token);
    const row = await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? LIMIT 1",
    ).bind(tokenHash).first();
    if (!row) return json({ signedIn: false }, 401);
    const rawExp = row.expires_at;
    let expMs = typeof rawExp === "number" ? rawExp : Date.parse(String(rawExp || ""));
    if (typeof rawExp === "number" && expMs < 1e12) expMs *= 1000;
    if (!Number.isFinite(expMs) || expMs <= Date.now()) return json({ signedIn: false }, 401);
    let name = null, picture = null;
    try {
      const identity = await env.DB.prepare("SELECT name, picture FROM shipsite_auth_identities WHERE user_sub=? LIMIT 1")
        .bind(row.user_sub).first();
      if (identity) { name = identity.name || null; picture = identity.picture || null; }
    } catch { /* identity table optional */ }
    let plan = "free", subscription = false;
    try {
      const ent = await env.DB.prepare("SELECT plan, status, expires_at FROM entitlements WHERE user_id=? LIMIT 1")
        .bind(row.user_sub).first();
      if (ent && (ent.status ?? "active") === "active" && (!ent.expires_at || Date.parse(ent.expires_at) > Date.now())) {
        plan = String(ent.plan ?? "free");
        subscription = plan !== "free";
      }
    } catch { /* plan table optional */ }
    return json({ signedIn: true, user: { email: row.user_email, name, picture }, plan, subscription }, 200);
  } catch {
    return json({ signedIn: false }, 401);
  }
}

// GET/POST /api/auth/logout — JSON for fetch, 303 home for a browser visit.
async function handleLogout(request, env) {
  const token = readCookieValues(request, SESSION_COOKIE)[0] || "";
  if (token && env.DB) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(tokenHash).run();
    } catch { /* best-effort session cleanup */ }
  }
  const headers = new Headers({ "Cache-Control": "no-store", Pragma: "no-cache" });
  for (const cookie of sessionCookieHeaders(request, "", 0)) headers.append("Set-Cookie", cookie);
  if (wantsJson(request) || (request.headers.get("x-requested-with") || "").toLowerCase() === "fetch") {
    headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }
  headers.set("Location", new URL(request.url).origin + "/");
  return new Response(null, { status: 303, headers });
}

function handleConfig(env) {
  if (!googleConfig(env)) return null;
  return json({ sign_in_ready: true, email_link_ready: false });
}

/**
 * Serve the site's own Google sign-in when the owner's client is bound.
 * Returns null for every route while GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET
 * are absent, so the platform bridge or the not-connected fallback answers.
 */
export async function handleGoogleAuth(request, env) {
  if (!googleConfig(env)) return null;
  let pathname = "/";
  try { pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/"; } catch { return null; }
  if (pathname === "/api/auth/logout" && (request.method === "GET" || request.method === "POST")) {
    try { return await handleLogout(request, env); } catch { return json({ ok: false }, 500); }
  }
  if (request.method !== "GET") return null;
  if (pathname === "/api/auth/me") {
    try { return await handleMe(request, env); } catch { return json({ signedIn: false }, 401); }
  }
  if (pathname === "/api/auth/config") return handleConfig(env);
  if (pathname === "/api/auth/google/start") {
    try { return await handleStart(request, env); } catch {
      return json({ error: "auth_start_failed" }, 503);
    }
  }
  if (pathname === "/api/auth/google/callback") {
    try {
      return await handleCallback(request, env);
    } catch (error) {
      try { console.warn("google_auth_callback_failed", String(error?.message ?? error).slice(0, 160)); } catch {}
      const origin = new URL(request.url).origin;
      if (wantsJson(request)) return json({ error: "auth_callback_failed" }, 503);
      return Response.redirect(origin + "/?sign_in=auth_callback_failed", 302);
    }
  }
  return null;
}
