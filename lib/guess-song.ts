// The guess-song-clip engine, split out of the component so the site's own
// measurement scripts can recompute answers independently: normalization and
// judging, the scoring rule, the iTunes Search resolution and the chart pools.
// No React, no site-config import.

export const MIN_UNLOCK = 0.1;
export const MAX_UNLOCK = 30;
export const RUN_LENGTH = 5;
export const BASE_POINTS = 10000;
export const UNLOCK_COST = 1000;
export const WRONG_COST = 500;

export type Track = {
  title: string;
  artist: string;
  previewUrl: string;
  artworkUrl: string;
  storeUrl: string;
  genre: string;
};

export type GuessSongError = { code: "search_fail" | "no_preview"; message: string };

export type PoolId =
  | "mix"
  | "rap"
  | "kpop";

export type PoolEntry = { title: string; artist: string; query: string };

export const POOL_RSS: Record<PoolId, string> = {
  mix: "https://itunes.apple.com/us/rss/topsongs/limit=200/json",
  rap: "https://itunes.apple.com/us/rss/topsongs/limit=100/genre=18/json",
  kpop: "https://itunes.apple.com/us/rss/topsongs/limit=100/genre=51/json",
};

export const POOL_LABEL: Record<PoolId, string> = {
  mix: "Chart mix",
  rap: "Hip-Hop",
  kpop: "K-pop",
};

/** Lowercase, strip diacritics, punctuation to spaces, drop a leading "the ". */
export function normalizeGuess(raw: string): string {
  const stripped = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.replace(/^the\s+/, "");
}

/** The comparable form of a track title: no parentheticals, no "feat.", normalized. */
export function normalizeTitle(raw: string): string {
  const base = raw
    .replace(/\s*[(\[{].*?[)\]}]/g, " ")
    .replace(/\s*feat\.?\s+.*$/i, " ")
    .replace(/\s*-\s*(remix|radio edit|single version|live).*$/i, " ");
  return normalizeGuess(base);
}

/** Token-set + substring judging: title or artist, whole or partial, spaces optional. */
export function judgeGuess(guess: string, track: { title: string; artist: string }): boolean {
  const g = normalizeGuess(guess);
  if (!g) return false;
  const t = normalizeTitle(track.title);
  const a = normalizeGuess(track.artist);
  const squash = (s: string) => s.replace(/\s+/g, "");
  const tokenSet = (s: string) => new Set(s.split(" ").filter(Boolean));
  const sameSet = (x: string, y: string) => {
    const sx = tokenSet(x);
    const sy = tokenSet(y);
    if (sx.size !== sy.size || sx.size === 0) return false;
    for (const tok of sx) if (!sy.has(tok)) return false;
    return true;
  };
  const part = (hay: string, needle: string) =>
    needle.length >= 3 && (hay === needle || hay.includes(needle) || needle.includes(hay) || sameSet(hay, needle) || squash(hay) === squash(needle));
  return part(t, g) || part(a, g);
}

/** 10,000 − 1,000 × whole seconds unlocked − 500 × wrong guesses, never below 0. */
export function songPoints(unlockSeconds: number, wrongGuesses: number): number {
  const unlock = Number.isFinite(unlockSeconds) ? Math.min(Math.max(unlockSeconds, MIN_UNLOCK), MAX_UNLOCK) : MIN_UNLOCK;
  const whole = Math.floor(unlock);
  return Math.max(0, BASE_POINTS - UNLOCK_COST * whole - WRONG_COST * Math.max(0, wrongGuesses));
}

/** English grouping: 10000 → "10,000". */
export function formatPoints(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function isGuessSongError(e: unknown): e is GuessSongError {
  return typeof e === "object" && e !== null && typeof (e as GuessSongError).code === "string" && typeof (e as GuessSongError).message === "string";
}

const ITUNES_RETRY_DELAY_MS = 700;

/** Fetch a keyless iTunes JSON endpoint once, then retry once: iTunes rate-limits
 * busy first loads, and a run that dies on a transient 403 reads as a broken game. */
async function fetchJsonRetry(url: string, signal?: AbortSignal): Promise<unknown> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, ITUNES_RETRY_DELAY_MS));
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`status ${res.status}`);
      return await res.json();
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  throw lastErr;
}

type ITunesResult = {
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  primaryGenreName?: string;
};

/** Resolve a search phrase to one real track with an official preview (keyless iTunes Search API). */
export async function searchTrack(query: string, signal?: AbortSignal): Promise<Track> {
  const q = query.trim();
  if (!q) {
    throw { code: "no_preview", message: "empty query" } as GuessSongError;
  }
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=8`;
  let data: { results?: ITunesResult[] };
  try {
    data = (await fetchJsonRetry(url, signal)) as { results?: ITunesResult[] };
  } catch {
    throw { code: "search_fail", message: "iTunes Search did not answer" } as GuessSongError;
  }
  const hit = (data.results ?? []).find((r) => r.previewUrl && r.trackName && r.artistName);
  if (!hit || !hit.previewUrl || !hit.trackName || !hit.artistName) {
    throw { code: "no_preview", message: "no official preview for that search" } as GuessSongError;
  }
  return {
    title: hit.trackName,
    artist: hit.artistName,
    previewUrl: hit.previewUrl,
    artworkUrl: (hit.artworkUrl100 ?? "").replace(/\/\d+x\d+bb\.(jpg|png)$/, "/300x300bb.$1"),
    storeUrl: hit.trackViewUrl ?? "https://music.apple.com/",
    genre: hit.primaryGenreName ?? "",
  };
}

type RSSEntry = {
  "im:name"?: { label?: string };
  "im:artist"?: { label?: string };
};

/** Draw a run's songs from a genre's real chart (keyless iTunes RSS feed). */
export async function drawRun(pool: PoolId, count = RUN_LENGTH, signal?: AbortSignal): Promise<PoolEntry[]> {
  const url = POOL_RSS[pool];
  let data: { feed?: { entry?: RSSEntry | RSSEntry[] } };
  try {
    data = (await fetchJsonRetry(url, signal)) as { feed?: { entry?: RSSEntry | RSSEntry[] } };
  } catch {
    throw { code: "search_fail", message: "the chart feed did not answer" } as GuessSongError;
  }
  const entries = data.feed?.entry;
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];
  const seen = new Set<string>();
  const pool2: PoolEntry[] = [];
  for (const entry of list) {
    const title = entry["im:name"]?.label ?? "";
    const artist = entry["im:artist"]?.label ?? "";
    if (!title || !artist) continue;
    const key = `${normalizeTitle(title)}|${normalizeGuess(artist)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pool2.push({ title, artist, query: `${title} ${artist}` });
  }
  if (pool2.length < count) {
    throw { code: "search_fail", message: "chart came back too small" } as GuessSongError;
  }
  // Fisher–Yates, then take the first `count`.
  for (let i = pool2.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool2[i], pool2[j]] = [pool2[j], pool2[i]];
  }
  return pool2.slice(0, count);
}

/** FNV-1a over a string, as an unsigned 32-bit seed: the daily's deterministic pick. */
export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Today's UTC date ("2027-01-05"): the daily draws by this key, so everyone
 * playing the same day hears the same song, and the song turns over at
 * 00:00 UTC. */
export function dailyDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** The daily challenge's one song: the chart pool sorted into a stable order,
 * then the UTC date's hash picks the index — no randomness in the draw, so
 * the same date on the same chart always lands on the same entry. */
export async function drawDaily(signal?: AbortSignal): Promise<PoolEntry> {
  const url = POOL_RSS.mix;
  let data: { feed?: { entry?: RSSEntry | RSSEntry[] } };
  try {
    data = (await fetchJsonRetry(url, signal)) as { feed?: { entry?: RSSEntry | RSSEntry[] } };
  } catch {
    throw { code: "search_fail", message: "the chart feed did not answer" } as GuessSongError;
  }
  const entries = data.feed?.entry;
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];
  const seen = new Set<string>();
  const pool2: PoolEntry[] = [];
  for (const entry of list) {
    const title = entry["im:name"]?.label ?? "";
    const artist = entry["im:artist"]?.label ?? "";
    if (!title || !artist) continue;
    const key = `${normalizeTitle(title)}|${normalizeGuess(artist)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pool2.push({ title, artist, query: `${title} ${artist}` });
  }
  if (pool2.length === 0) {
    throw { code: "search_fail", message: "chart came back empty" } as GuessSongError;
  }
  pool2.sort((a, b) => a.query.localeCompare(b.query));
  const day = dailyDateKey();
  const picked = pool2[hashString(`${day}|guess-the-song-daily`) % pool2.length];
  return { ...picked, query: `${picked.title} ${picked.artist}` };
}

/** Match a chart/search artist against a directory name: normalized equality or containment. */
export function sameArtist(a: string, b: string): boolean {
  const na = normalizeGuess(a);
  const nb = normalizeGuess(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

/** Draw a run's songs from one artist's catalog: their own tracks resolved through
 * iTunes Search (keyless, official previews only), deduplicated and shuffled. */
export async function drawArtistRun(artist: string, count = RUN_LENGTH, signal?: AbortSignal): Promise<PoolEntry[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&entity=song&limit=200`;
  let data: { results?: ITunesResult[] };
  try {
    data = (await fetchJsonRetry(url, signal)) as { results?: ITunesResult[] };
  } catch {
    throw { code: "search_fail", message: "the artist search did not answer" } as GuessSongError;
  }
  const seen = new Set<string>();
  const pool2: PoolEntry[] = [];
  for (const r of data.results ?? []) {
    if (!r.previewUrl || !r.trackName || !r.artistName) continue;
    if (!sameArtist(r.artistName, artist)) continue;
    const key = `${normalizeTitle(r.trackName)}|${normalizeGuess(r.artistName)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pool2.push({ title: r.trackName, artist: r.artistName, query: `${r.trackName} ${r.artistName}` });
  }
  if (pool2.length < count) {
    throw { code: "search_fail", message: "not enough tracks for that artist" } as GuessSongError;
  }
  // Fisher–Yates, then take the first `count`.
  for (let i = pool2.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool2[i], pool2[j]] = [pool2[j], pool2[i]];
  }
  return pool2.slice(0, count);
}

/** The artist directory: the most-charted artists across the site's pools,
 * read at build time from the same live iTunes charts the runs draw from.
 * Falls back to a fixed list of artists a chart run always carries when the
 * feeds do not answer, so the grid is never empty. */
const DIRECTORY_FALLBACK = [
  "Taylor Swift", "The Weeknd", "Drake", "Billie Eilish", "Sabrina Carpenter", "SZA",
  "Dua Lipa", "Olivia Rodrigo", "Kendrick Lamar", "Bad Bunny", "Post Malone", "Ariana Grande",
  "Doja Cat", "Ed Sheeran", "Bruno Mars", "Lady Gaga", "Miley Cyrus", "Justin Bieber",
  "Eminem", "BTS", "Stray Kids", "NewJeans", "ROSÉ", "Jennie",
];

export async function artistDirectory(count = 24, signal?: AbortSignal): Promise<string[]> {
  const tally = new Map<string, number>();
  const feeds = await Promise.allSettled(
    Object.values(POOL_RSS).map(async (url) => {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.json()) as { feed?: { entry?: RSSEntry | RSSEntry[] } };
    }),
  );
  for (const feed of feeds) {
    if (feed.status !== "fulfilled") continue;
    const entries = feed.value.feed?.entry;
    const list = Array.isArray(entries) ? entries : entries ? [entries] : [];
    for (const entry of list) {
      const artist = entry["im:artist"]?.label ?? "";
      if (!artist) continue;
      tally.set(artist, (tally.get(artist) ?? 0) + 1);
    }
  }
  if (tally.size === 0) return DIRECTORY_FALLBACK.slice(0, count);
  return [...tally.entries()]
    .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
    .slice(0, count)
    .map(([artist]) => artist);
}
