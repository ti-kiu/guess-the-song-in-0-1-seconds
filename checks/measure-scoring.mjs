// measures/measure-scoring.mjs — recompute the site's scoring and daily draw
// against the real shipped lib (lib/guess-song.ts) for several inputs.
// Runs from the site root with: node --experimental-strip-types checks/measure-scoring.mjs
// verify_live runs it after the browsers with SHIPSITE_URL set (unused here:
// every value is recomputed locally from the shipped code).
import {
  songPoints,
  formatPoints,
  hashString,
  dailyDateKey,
  drawDaily,
  sameArtist,
} from "../lib/guess-song.ts";

const results = [];
const record = (name, ok, value, unit, detail) =>
  results.push({ name, ok: !!ok, value, unit, detail: String(detail).slice(0, 120) });

// 1. songPoints: independent formula recompute — 10,000 − 1,000 × whole seconds
// unlocked − 500 × wrong guesses, clamped to [0.1, 30] unlock and floor 0.
const table = [
  [0.1, 0, 10000],
  [0.5, 0, 10000], // nothing whole unlocked yet
  [1.0, 0, 9000],
  [1.1, 1, 8500],
  [2.1, 2, 7000],
  [5.9, 1, 4500],
  [30, 0, 0],
  [30, 4, 0], // floor at 0
  [-3, 0, 10000], // below MIN_UNLOCK clamps up
  [99, 0, 0], // above MAX_UNLOCK clamps down
  [Number.NaN, 0, 10000], // non-finite falls back to the minimum
];
let ptsOk = true;
const ptsBad = [];
for (const [unlock, wrong, expected] of table) {
  const got = songPoints(unlock, wrong);
  const u = Number.isFinite(unlock) ? Math.min(Math.max(unlock, 0.1), 30) : 0.1;
  const formula = Math.max(0, 10000 - 1000 * Math.floor(u) - 500 * Math.max(0, wrong));
  if (got !== expected || got !== formula) {
    ptsOk = false;
    ptsBad.push(`songPoints(${unlock},${wrong}) = ${got}, want ${expected} (formula ${formula})`);
  }
}
record("songPoints table", ptsOk, ptsOk ? 10 : ptsBad.length, "cases", ptsOk ? "bounds 0..10000" : ptsBad.join("; "));

// 2. formatPoints: English grouping as the card and results render it.
const fmtOk = formatPoints(10000) === "10,000" && formatPoints(500) === "500" && formatPoints(0) === "0";
record("formatPoints grouping", fmtOk, formatPoints(10000), "string", 'want "10,000"');

// 3. sameArtist: the directory matcher — exact, contained, squashed punctuation.
const artOk =
  sameArtist("Taylor Swift", "Taylor Swift") === true &&
  sameArtist("The Weeknd", "Weeknd") === true &&
  sameArtist("ROSÉ", "ROSE") === true &&
  sameArtist("Dua Lipa", "Bad Bunny") === false;
record("sameArtist matching", artOk, artOk ? 4 : 0, "cases", "exact/contain/squash/negative");

// 4. hashString: FNV-1a recomputed independently + determinism across calls.
function fnv1a(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const samples = ["2027-01-05|guess-the-song-daily", "chart", "kpop|lane", "rap|lane", "a"];
let hashOk = true;
for (const s of samples) if (hashString(s) !== fnv1a(s)) hashOk = false;
if (hashString("hello") !== hashString("hello")) hashOk = false;
record("hashString FNV-1a", hashOk, hashString(samples[0]), "uint32", "independent recompute, 5 samples");

// 5. dailyDateKey: UTC YYYY-MM-DD shape.
record("dailyDateKey UTC shape", /^\d{4}-\d{2}-\d{2}$/.test(dailyDateKey()), dailyDateKey(), "date", "UTC calendar day");

// 6. drawDaily: the shipped draw against the live chart feed — deterministic
// (same date ⇒ same entry twice) and a real pool entry.
let dailyOk = false;
let dailyDetail = "drawDaily threw";
try {
  const a = await drawDaily();
  const b = await drawDaily();
  dailyOk =
    typeof a?.title === "string" && a.title.length > 0 &&
    typeof a?.artist === "string" && a.artist.length > 0 &&
    a.title === b.title && a.artist === b.artist;
  dailyDetail = dailyOk ? `"${a.title}" — ${a.artist}` : `mismatch: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
} catch (e) {
  dailyDetail = `drawDaily error: ${String(e && e.message ? e.message : e).slice(0, 90)}`;
}
record("daily draw deterministic", dailyOk, dailyOk ? 2 : 0, "calls", dailyDetail);

for (const r of results) {
  console.log("MEASURE " + JSON.stringify(r));
}
process.exit(results.every((r) => r.ok) ? 0 : 1);
