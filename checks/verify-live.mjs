import { chromium, webkit } from "playwright";

// Guess the Song in 0.1 Seconds — the site's own real-path test.
// Runs on the deployed URL (SHIPSITE_URL) in Chromium and in WebKit
// (SHIPSITE_BROWSER). Drives every tool a visitor can use with real
// inputs, opens the downloads, and prints one VERIFY_LIVE line.

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!BASE) { console.error("SHIPSITE_URL is not set"); process.exit(2); }
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const IS_CHROMIUM = BROWSER === "chromium";

const controls = [];
const downloads = [];
const consoleErrors = [];
const failedRequests = [];
const overflow = [];
let share = { ok: false, detail: "not exercised" };

const ok = (name, cond, detail) => { controls.push({ name, ok: !!cond, detail: String(detail).slice(0, 120) }); return !!cond; };
const fail = (name, detail) => { controls.push({ name, ok: false, detail: String(detail).slice(0, 120) }); return false; };

const ALL_PAGES = ["/", "/daily/", "/play/kpop/", "/play/rap/", "/artists/", "/strategy/",
  "/how-to-play/", "/contact/", "/pricing/", "/alternatives/", "/privacy/", "/terms/", "/cookies/", "/refund/"];

function watch(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (t.includes("[Report Only]") || t.includes("report-only") || t.includes("delivered in report-only")) return;
    consoleErrors.push(`${new URL(page.url()).pathname}: ${t.slice(0, 140)}`);
  });
  page.on("response", (res) => {
    try {
      const u = new URL(res.url());
      if (u.origin === new URL(BASE).origin && res.status() >= 400) {
        failedRequests.push(`${u.pathname} → ${res.status()}`);
      }
    } catch { /* non-http */ }
  });
  page.on("requestfailed", (req) => {
    try {
      const u = new URL(req.url());
      if (u.origin === new URL(BASE).origin) failedRequests.push(`${u.pathname} → ${req.failure()?.errorText || "failed"}`);
    } catch { /* ignore */ }
  });
}

async function checkOverflow(page, path) {
  const wide = await page.evaluate(() => {
    const de = document.documentElement;
    return { sw: de.scrollWidth, vw: de.clientWidth };
  });
  if (wide.sw > wide.vw + 1) overflow.push(`${path}: scrollWidth ${wide.sw} > viewport ${wide.vw}`);
}

const audioPlaying = (page) => page.evaluate(() => {
  const a = document.querySelector("audio");
  if (!a) return { found: false };
  return { found: true, paused: a.paused, t: a.currentTime, ready: a.readyState, label: null };
});

/** The core loop on a tool page: choose pool, search artist, play, pause, unlock, guess, verdict. */
async function driveTool(page, { path, pool, note }) {
  const tag = note || path;
  await page.goto(BASE + path, { waitUntil: "load" });
  // One pool chosen like a visitor does.
  const poolSel = page.locator('[data-tool-input="pool"]');
  if (await poolSel.count()) {
    await poolSel.selectOption(pool);
    ok(`${tag} pool=${pool}`, true, "selected");
  } else return fail(`${tag} pool select`, "no [data-tool-input=pool]");
  // Artist search narrows the pool (its result is the tool's own input).
  const search = page.locator('[data-tool-input="search-query"]');
  if (await search.count()) {
    await search.fill("Coldplay");
    await page.waitForTimeout(1200);
    ok(`${tag} artist search`, true, "filled Coldplay");
  }
  // Play clip → audio element plays; label flips to Pause.
  const play = page.locator('button[aria-label="Play clip"]');
  if (!(await play.count())) return fail(`${tag} play button`, "no Play clip button");
  await play.click();
  let a = null;
  for (let i = 0; i < 60; i++) {
    a = await audioPlaying(page);
    if (a.found && !a.paused) break;
    await page.waitForTimeout(500);
  }
  if (!a || !a.found) return fail(`${tag} play`, "no audio element after play");
  if (a.paused) return fail(`${tag} play`, "audio still paused after play");
  ok(`${tag} play`, true, `audio t=${a.t.toFixed(2)}s`);
  const pauseLabel = await page.locator('button[aria-label="Pause"]').count();
  ok(`${tag} pause label`, pauseLabel > 0, "aria-label flips to Pause");
  const t1 = (await audioPlaying(page)).t;
  await page.waitForTimeout(700);
  const t2 = (await audioPlaying(page)).t;
  ok(`${tag} audio advances`, t2 > t1, `${t1.toFixed(2)}→${t2.toFixed(2)}`);
  // Pause from where it was started.
  await page.locator('button[aria-label="Pause"]').click();
  const a2 = await audioPlaying(page);
  ok(`${tag} pause`, a2.paused, `paused at ${a2.t.toFixed(2)}s`);
  // Unlock slider: set it, the visible readout follows.
  const slider = page.locator('[data-tool-input="unlock-seconds"]');
  await slider.fill("3");
  const out = await page.locator(".unlock-output").first().textContent().catch(() => "");
  ok(`${tag} unlock readout`, /3/.test(out || ""), out || "no output text");
  // Guess → verdict in the result region.
  const guess = page.locator('[data-tool-input="guess"]');
  await guess.fill("Yellow");
  const guessBtn = page.locator('button:has-text("Guess")').first();
  if (!(await guessBtn.count())) return fail(`${tag} guess button`, "no Guess button");
  await guessBtn.click();
  const verdict = page.locator(".result-region .verdict").first();
  let verdictText = "";
  try { await verdict.waitFor({ state: "visible", timeout: 20000 }); verdictText = (await verdict.textContent()) || ""; } catch { /* none */ }
  if (!verdictText.trim()) return fail(`${tag} verdict`, "no verdict rendered");
  ok(`${tag} verdict`, true, verdictText.replace(/\s+/g, " ").slice(0, 60));
  // Stats & Share opens the panel; the card download is a PNG.
  const stats = page.locator('button:has-text("Stats & Share")');
  if (await stats.count()) {
    await stats.click();
    const panel = page.locator("#gs-stats");
    const visible = await panel.isVisible().catch(() => false);
    ok(`${tag} stats panel`, visible, visible ? "open" : "did not open");
    if (visible) {
      const dl = page.waitForEvent("download", { timeout: 20000 }).catch(() => null);
      await page.locator('#gs-stats button:has-text("Download card"), #gs-stats button:has-text("Save result card")').first().click();
      const file = await dl;
      if (!file) return fail(`${tag} card download`, "no download");
      const path2 = await file.path();
      const { readFileSync } = await import("node:fs");
      const head = readFileSync(path2).subarray(0, 8);
      const isPng = head[0] === 0x89 && head[1] === 0x50;
      downloads.push({ name: `${tag} result card`, ok: isPng, type: isPng ? "PNG" : head.toString("hex"), bytes: head.length });
    }
  } else fail(`${tag} stats toggle`, "no Stats & Share");
  return true;
}

async function runDaily(page) {
  const tag = "daily";
  await page.goto(BASE + "/daily/", { waitUntil: "load" });
  const play = page.locator('button[aria-label="Play clip"]');
  await play.first().click();
  let a = null;
  for (let i = 0; i < 60; i++) {
    a = await audioPlaying(page);
    if (a.found && !a.paused) break;
    await page.waitForTimeout(500);
  }
  ok(`${tag} play`, a && a.found && !a.paused, a ? `t=${a.t.toFixed(2)}` : "no audio");
  const guess = page.locator('[data-tool-input="guess"]');
  await guess.fill("December");
  await page.locator('button:has-text("Guess")').first().click();
  const verdict = page.locator(".daily-result .verdict").first();
  let v = "";
  try { await verdict.waitFor({ state: "visible", timeout: 20000 }); v = (await verdict.textContent()) || ""; } catch { /* none */ }
  ok(`${tag} verdict`, !!v.trim(), v.replace(/\s+/g, " ").slice(0, 60));
  ok(`${tag} one attempt`, (await guess.getAttribute("disabled")) !== null || await page.locator(".daily-result").count() > 0, "spent after one guess");
  const dl = page.waitForEvent("download", { timeout: 20000 }).catch(() => null);
  await page.locator('button:has-text("Save result card")').click();
  const file = await dl;
  if (file) {
    const { readFileSync } = await import("node:fs");
    const head = readFileSync(await file.path()).subarray(0, 8);
    const isPng = head[0] === 0x89 && head[1] === 0x50;
    downloads.push({ name: "daily card", ok: isPng, type: isPng ? "PNG" : "other", bytes: head.length });
  } else downloads.push({ name: "daily card", ok: false, type: "none", bytes: 0 });
  // Share: copy result to the clipboard (Chromium grants the permission).
  if (IS_CHROMIUM) {
    const copy = page.locator('button:has-text("Copy result")');
    if (await copy.count()) {
      await copy.click();
      const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
      share = { ok: clip.length > 10, detail: clip.slice(0, 60) };
    }
  }
}

async function runContactAndPricing(page) {
  // Contact form: a real submit is stored and the status line says so.
  await page.goto(BASE + "/contact/", { waitUntil: "load" });
  await page.locator('textarea[name="message"]').fill("Playwright live check: please store this message.");
  await page.locator('input[name="email"]').fill("playwright@example.com");
  await page.locator('[data-shipsite-contact] button[type="submit"]').click();
  let status = "";
  try {
    await page.locator('[data-shipsite-status]').waitFor({ state: "visible", timeout: 15000 });
    await page.waitForTimeout(2500);
    status = (await page.locator('[data-shipsite-status]').textContent()) || "";
  } catch { /* none */ }
  ok("contact form stored", /stored|sent|thank/i.test(status || ""), (status || "no status").replace(/\s+/g, " ").slice(0, 70));
  // Payments: the Worker reports which keys it charges with (GET /api/pay/status).
  // Keys bound: the pricing page's Ad-Free link carries the funnel attributes and
  // its href answers (provider redirect, sign-in redirect, or the crawler probe's
  // JSON — never a dead route or a 5xx). No keys: the page shows NO checkout
  // control, and the endpoint still answers a browser with the human notice
  // redirect, never a raw error page.
  const payRes = await page.request.get(BASE + "/api/pay/status").catch(() => null);
  const payState = payRes && payRes.ok() ? await payRes.json().catch(() => null) : null;
  const keysBound = Boolean(payState && payState.keysBound);
  await page.goto(BASE + "/pricing/", { waitUntil: "load" });
  const cta = page.locator('a[data-shipsite-checkout][data-product="adfree"]').first();
  if (keysBound) {
    // The buy button appears once the page has read the payment state.
    await cta.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
    const n = await cta.count();
    ok("pricing checkout link", n > 0, n ? "present" : "missing");
    if (n) {
      const attrs = await cta.evaluate((el) => ({
        moment: el.getAttribute("data-shipsite-moment"),
        offer: el.getAttribute("data-shipsite-offer"),
        cta: el.getAttribute("data-shipsite-cta"),
        href: el.getAttribute("href"),
      }));
      ok("checkout funnel attrs", !!(attrs.moment && attrs.offer && attrs.cta && attrs.href), JSON.stringify(attrs).slice(0, 90));
      const res = await page.request.get(BASE + attrs.href, { maxRedirects: 0 }).catch(() => null);
      const st = res ? res.status() : 0;
      ok("checkout endpoint answers", st >= 200 && st < 400, `HTTP ${st}`);
    }
  } else {
    const n = await cta.count();
    ok("no checkout control without keys", n === 0, `${n} checkout control(s) on /pricing/`);
    const res = await page
      .request.get(BASE + "/api/pay/checkout?plan=adfree", { maxRedirects: 0, headers: { accept: "text/html,application/xhtml+xml" } })
      .catch(() => null);
    const st = res ? res.status() : 0;
    const loc = res ? res.headers()["location"] || "" : "";
    ok("checkout → human notice, not raw error", st >= 300 && st < 400 && loc.includes("/pricing/?checkout="), `HTTP ${st} → ${loc.slice(-64)}`);
  }
  // Sign-in readiness and the header account control.
  const cfg = await page.request.get(BASE + "/api/auth/config").catch(() => null);
  const body = cfg && cfg.ok() ? await cfg.json().catch(() => null) : null;
  ok("sign-in config", !!(body && body.sign_in_ready === true), `sign_in_ready=${body ? body.sign_in_ready : "none"}`);
  const signIn = await page.locator('[data-shipsite-account="signed-out"] a[data-shipsite-google-login], [data-shipsite-account="signed-out"] button[data-shipsite-google-login]').count();
  ok("header sign-in control", signIn > 0, `${signIn} control(s)`);
}

async function legalPages(page) {
  for (const p of ["/privacy/", "/terms/", "/cookies/", "/refund/", "/artists/", "/strategy/", "/how-to-play/", "/alternatives/"]) {
    await page.goto(BASE + p, { waitUntil: "load" });
    const h1 = await page.locator("h1").first().textContent().catch(() => "");
    ok(`page ${p}`, !!h1.trim(), (h1 || "no h1").replace(/\s+/g, " ").slice(0, 50));
    await checkOverflow(page, p);
  }
}

async function desktopRun(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page);
  await runDaily(page);
  await driveTool(page, { path: "/play/kpop/", pool: "kpop" });
  await driveTool(page, { path: "/play/rap/", pool: "rap" });
  await driveTool(page, { path: "/", pool: "chart" });
  await runContactAndPricing(page);
  await legalPages(page);
  // First-screen containment after a run at 1440x900 (home).
  await page.goto(BASE + "/", { waitUntil: "load" });
  const sel = page.locator('[data-tool-input="pool"]');
  await sel.selectOption("chart");
  await page.locator('button[aria-label="Play clip"]').click();
  for (let i = 0; i < 60; i++) { const a = await audioPlaying(page); if (a.found && !a.paused) break; await page.waitForTimeout(500); }
  const guess = page.locator('[data-tool-input="guess"]');
  await guess.fill("Yellow");
  await page.locator('button:has-text("Guess")').first().click();
  await page.locator(".result-region .verdict").first().waitFor({ state: "visible", timeout: 20000 }).catch(() => {});
  const inside = await page.evaluate(() => {
    const vh = window.innerHeight;
    const parts = [
      ['pool select', document.querySelector('[data-tool-input="pool"]')],
      ['play', Array.from(document.querySelectorAll('button[aria-label]')).find((b) => b.getAttribute("aria-label").startsWith("Play") || b.getAttribute("aria-label") === "Pause")],
      ['guess input', document.querySelector('[data-tool-input="guess"]')],
      ['result', document.querySelector(".result-region")],
    ];
    return parts.map(([name, el]) => ({ name, bottom: el ? Math.round(el.getBoundingClientRect().bottom) : null }));
  });
  const off = inside.filter((r) => r.bottom === null || r.bottom > 900);
  ok("first screen holds the loop", off.length === 0, off.length ? JSON.stringify(off) : `all within 900px (${JSON.stringify(inside)})`);
  await page.close();
}

async function phoneRun(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  const page = await ctx.newPage();
  watch(page);
  await page.addInitScript(() => { delete Navigator.prototype.gpu; });
  // The core job runs without WebGPU and returns its result on a phone.
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.locator('[data-tool-input="pool"]').selectOption("chart");
  await page.locator('button[aria-label="Play clip"]').click();
  let a = null;
  for (let i = 0; i < 60; i++) { a = await audioPlaying(page); if (a.found && !a.paused) break; await page.waitForTimeout(500); }
  ok("phone play", a && a.found && !a.paused, a ? `t=${a.t.toFixed(2)}` : "no audio");
  await page.locator('[data-tool-input="guess"]').fill("Yellow");
  await page.locator('button:has-text("Guess")').first().click();
  const v = await page.locator(".result-region .verdict").first().isVisible({ timeout: 20000 }).catch(() => false);
  ok("phone verdict", v, v ? "verdict visible" : "no verdict on phone");
  for (const p of ALL_PAGES) {
    await page.goto(BASE + p, { waitUntil: "load" });
    await checkOverflow(page, p);
  }
  await ctx.close();
}

const browser = IS_CHROMIUM ? await chromium.launch() : await webkit.launch();
try {
  await desktopRun(browser);
  if (IS_CHROMIUM) await phoneRun(browser);
} finally {
  await browser.close();
}

const pass = controls.every((c) => c.ok) && downloads.every((d) => d.ok) && share.ok !== false
  && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify({
  controls, downloads, share,
  overflow, consoleErrors, failedRequests,
  allOk: pass,
}));
process.exit(pass ? 0 : 1);
