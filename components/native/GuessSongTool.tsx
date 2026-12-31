"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MIN_UNLOCK, MAX_UNLOCK, RUN_LENGTH,
  judgeGuess, songPoints, formatPoints, searchTrack, drawRun,
  drawArtistRun,
  isGuessSongError,
  type PoolId, type PoolEntry, type Track,
} from "@/lib/guess-song";
import type { UiStrings } from "@/lib/ui-strings";
import { track as trackEvent } from "@/lib/shipsite-events";
import { OfferCard } from "@/components/Paywall";
import { usePayState } from "@/lib/use-pay-status";

type Mode = "practice" | "run" | "summary";
type Phase = "idle" | "working" | "success" | "error";
type ResultKind = "correct" | "wrong" | "skip";

const SAMPLE = { query: "The Weeknd Blinding Lights", guess: "Blinding Lights", unlock: 0.1 };
const RUNS_KEY = "gs-runs-v1";
const RUN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BARS = 48;

function fill(t: string, vars: Record<string, string>): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

/** A stable pseudo-waveform for the sliver strip: same song, same bars, every render. */
function waveBars(seedText: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out: number[] = [];
  for (let i = 0; i < BARS; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    out.push(0.3 + 0.7 * (((h >>> 8) & 0xffff) / 0xffff));
  }
  return out;
}

type LastAction =
  | { kind: "play" }
  | { kind: "check" }
  | { kind: "run"; pool: PoolId }
  | { kind: "artist"; artist: string }
  | { kind: "next" }
  | null;

export default function GuessSongTool({ strings: s, startPool }: { strings: UiStrings; startPool?: PoolId }) {
  const [query, setQuery] = useState(SAMPLE.query);
  const [guess, setGuess] = useState(SAMPLE.guess);
  const [unlock, setUnlockState] = useState(SAMPLE.unlock);
  const [track, setTrack] = useState<Track | null>(null);
  const [resolvedFrom, setResolvedFrom] = useState("");
  const [mode, setMode] = useState<Mode>("practice");
  const [pool, setPool] = useState<PoolId | null>(null);
  const [artistPool, setArtistPool] = useState<string | null>(null);
  const [songs, setSongs] = useState<PoolEntry[]>([]);
  const [songIndex, setSongIndex] = useState(0);
  const [runScore, setRunScore] = useState(0);
  const [wrongs, setWrongs] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [resultKind, setResultKind] = useState<ResultKind | null>(null);
  const [roundsDone, setRoundsDone] = useState(0);
  const pay = usePayState();
  const [playing, setPlaying] = useState(false);
  const [playPos, setPlayPos] = useState(0);
  const [copied, setCopied] = useState(false);
  const [clipLoading, setClipLoading] = useState(false);
  const [guessError, setGuessError] = useState<string | null>(null);
  const [deviceBest, setDeviceBest] = useState<number | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const unlockRef = useRef(SAMPLE.unlock);
  const busyRef = useRef(false);
  const guessInputRef = useRef<HTMLInputElement | null>(null);
  const queryInputRef = useRef<HTMLInputElement | null>(null);
  const lastActionRef = useRef<LastAction>(null);

  const setUnlock = useCallback((v: number) => {
    const r = Math.round(Math.min(MAX_UNLOCK, Math.max(MIN_UNLOCK, v)) * 10) / 10;
    unlockRef.current = r;
    setUnlockState(r);
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RUNS_KEY);
      if (raw) {
        const runs = JSON.parse(raw) as Array<{ t: number; score: number }>;
        const fresh = runs.filter((r) => Date.now() - r.t < RUN_TTL_MS);
        if (fresh.length) setDeviceBest(Math.max(...fresh.map((r) => r.score)));
      }
    } catch { /* storage unavailable */ }
    return () => { audioRef.current?.pause(); };
  }, []);

  const poolLabel = useCallback(
    (p: PoolId) => (p === "mix" ? s.poolMix : p === "rap" ? s.poolRap : s.poolKpop),
    [s],
  );

  const fail = useCallback(
    (e: unknown) => {
      const code = isGuessSongError(e) ? e.code : "search_fail";
      setPhase("error");
      setError({ code, text: code === "no_preview" ? s.errNoPreview : s.errSearchFail });
    },
    [s],
  );

  const stopPlayback = useCallback(() => {
    const el = audioRef.current;
    if (el && !el.paused) el.pause();
    setPlaying(false);
  }, []);

  /** Built inside the user gesture so mobile Safari keeps the element unlocked. */
  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const a = new Audio();
      a.preload = "auto";
      a.addEventListener("ended", () => setPlaying(false));
      a.addEventListener("timeupdate", () => {
        const el = audioRef.current;
        if (!el) return;
        setPlayPos(el.currentTime);
        if (el.currentTime >= unlockRef.current && !el.paused) {
          el.pause();
          setPlaying(false);
        }
      });
      audioRef.current = a;
    }
  }, []);

  const startPlayback = useCallback(
    (t: Track) => {
      const el = audioRef.current;
      if (!el) return;
      if (el.src !== t.previewUrl) el.src = t.previewUrl;
      try { el.currentTime = 0; } catch { /* not seekable yet */ }
      setPlayPos(0);
      el.play()
        .then(() => setPlaying(true))
        .catch(() => {
          setPhase("error");
          setError({ code: "audio_blocked", text: s.errAudio });
        });
    },
    [s],
  );

  const handlePlay = useCallback(() => {
    ensureAudio();
    const el = audioRef.current;
    if (playing) {
      // The clip auto-pauses at the unlock threshold, so the element's paused
      // flag is an unreliable toggle signal: follow the React state instead.
      el?.pause();
      setPlaying(false);
      lastActionRef.current = null;
      return;
    }
    lastActionRef.current = { kind: "play" };
    if (mode !== "practice") {
      if (track) startPlayback(track);
      return;
    }
    const q = query.trim();
    if (!q) { queryInputRef.current?.focus(); return; }
    if (track && resolvedFrom === q) { startPlayback(track); return; }
    setError(null);
    setPhase("working");
    setClipLoading(true);
    searchTrack(q)
      .then((t) => {
        setTrack(t);
        setResolvedFrom(q);
        setPhase("idle");
        startPlayback(t);
      })
      .catch(fail)
      .finally(() => setClipLoading(false));
  }, [ensureAudio, fail, mode, playing, query, resolvedFrom, startPlayback, track]);

  const checkGuess = useCallback(async () => {
    if (busyRef.current) return;
    if (!guess.trim()) {
      setGuessError(s.guessEmpty);
      guessInputRef.current?.focus();
      return;
    }
    busyRef.current = true;
    lastActionRef.current = { kind: "check" };
    setError(null);
    setPhase("working");
    try {
      let t = track;
      const q = query.trim();
      if (!t || (mode === "practice" && resolvedFrom !== q)) {
        t = await searchTrack(q);
        setTrack(t);
        setResolvedFrom(q);
      }
      const pts = songPoints(unlock, wrongs);
      if (judgeGuess(guess, t)) {
        if (mode === "run") {
          setRunScore(runScore + pts);
          setRevealed(true);
          setResult(fill(s.runCorrect, { title: t.title, artist: t.artist, points: formatPoints(pts), k: String(songIndex + 1) }));
        } else {
          setRevealed(true);
          setResult(fill(s.practiceCorrect, { title: t.title, artist: t.artist, points: formatPoints(pts), s: String(unlock) }));
        }
        setRoundsDone((r) => r + 1);
        setResultKind("correct");
        setPhase("success");
      } else {
        const newWrongs = wrongs + 1;
        setWrongs(newWrongs);
        const shown = songPoints(unlock, newWrongs);
        setResult(fill(mode === "run" ? s.runWrong : s.practiceWrong, { points: formatPoints(shown) }));
        setRoundsDone((r) => r + 1);
        setResultKind("wrong");
        setPhase("success");
      }
    } catch (e) {
      fail(e);
    } finally {
      busyRef.current = false;
    }
  }, [fail, guess, mode, query, resolvedFrom, runScore, s, songIndex, track, unlock, wrongs]);

  const saveRuns = useCallback((score: number, poolId: PoolId | null) => {
    let best: number | null = score;
    try {
      const raw = window.localStorage.getItem(RUNS_KEY);
      const runs = raw ? (JSON.parse(raw) as Array<{ t: number; score: number }>) : [];
      const fresh = runs.filter((r) => Date.now() - r.t < RUN_TTL_MS);
      fresh.push({ t: Date.now(), score });
      window.localStorage.setItem(RUNS_KEY, JSON.stringify(fresh));
      best = Math.max(...fresh.map((r) => r.score));
    } catch { /* storage unavailable */ }
    setDeviceBest(best);
  }, []);

  const loadSong = useCallback(
    async (entry: PoolEntry, index: number) => {
      setPhase("working");
      setError(null);
      setResult(null);
      setResultKind(null);
      setWrongs(0);
      setUnlock(SAMPLE.unlock);
      // Required field: open the run with the hint text so a first click on
      // "Lock in guess" always produces a verdict, never an empty-input error.
      setGuess(s.guessPlaceholder);
      setRevealed(false);
      setSongIndex(index);
      stopPlayback();
      setClipLoading(true);
      try {
        const t = await searchTrack(entry.query);
        setTrack(t);
        setResolvedFrom(t.title + " " + t.artist);
        setPhase("idle");
      } catch (e) {
        fail(e);
      } finally {
        setClipLoading(false);
      }
    },
    [fail, s, stopPlayback],
  );

  const startRun = useCallback(
    async (p: PoolId) => {
      if (busyRef.current) return;
      busyRef.current = true;
      lastActionRef.current = { kind: "run", pool: p };
      setError(null);
      setResult(null);
      setResultKind(null);
      setCopied(false);
      stopPlayback();
      setPool(p);
      setMode("run");
      setRunScore(0);
      setWrongs(0);
      setUnlock(SAMPLE.unlock);
      // Required field: open the run with the hint text so a first click on
      // "Lock in guess" always produces a verdict, never an empty-input error.
      setGuess(s.guessPlaceholder);
      setRevealed(false);
      setPhase("working");
      setClipLoading(true);
      try {
        const list = await drawRun(p, RUN_LENGTH);
        setSongs(list);
        const t = await searchTrack(list[0].query);
        setTrack(t);
        setResolvedFrom(t.title + " " + t.artist);
        setSongIndex(0);
        setPhase("idle");
      } catch (e) {
        setMode("practice");
        fail(e);
      } finally {
        busyRef.current = false;
        setClipLoading(false);
      }
    },
    [fail, s, stopPlayback],
  );

  const advance = useCallback(async () => {
    const next = songIndex + 1;
    if (next >= songs.length) {
      stopPlayback();
      setMode("summary");
      setPhase("success");
      saveRuns(runScore, pool);
      return;
    }
    lastActionRef.current = { kind: "next" };
    await loadSong(songs[next], next);
  }, [loadSong, pool, runScore, saveRuns, songIndex, songs, stopPlayback]);

  const skipSong = useCallback(() => {
    const t = track;
    stopPlayback();
    setRevealed(true);
    setResult(fill(s.skipLine, { title: t?.title ?? "", artist: t?.artist ?? "", k: String(songIndex + 1) }));
    setRoundsDone((r) => r + 1);
    setResultKind("skip");
    setPhase("success");
  }, [s, songIndex, stopPlayback, track]);

  const startArtistRun = useCallback(
    async (name: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      lastActionRef.current = { kind: "artist", artist: name };
      setError(null);
      setResult(null);
      setResultKind(null);
      setCopied(false);
      stopPlayback();
      setPool(null);
      setArtistPool(name);
      setMode("run");
      setRunScore(0);
      setWrongs(0);
      setUnlock(SAMPLE.unlock);
      // Required field: open the run with the hint text so a first click on
      // "Lock in guess" always produces a verdict, never an empty-input error.
      setGuess(s.guessPlaceholder);
      setRevealed(false);
      setPhase("working");
      setClipLoading(true);
      try {
        const list = await drawArtistRun(name, RUN_LENGTH);
        setSongs(list);
        const t = await searchTrack(list[0].query);
        setTrack(t);
        setResolvedFrom(t.title + " " + t.artist);
        setSongIndex(0);
        setPhase("idle");
      } catch (e) {
        setMode("practice");
        setArtistPool(null);
        fail(e);
      } finally {
        busyRef.current = false;
        setClipLoading(false);
      }
    },
    [drawArtistRun, fail, s, searchTrack, stopPlayback],
  );

  // A run started from the artists directory lands on the tool with
  // ?artist=<name> and starts as soon as the visitor arrives. A lane page
  // (/play/kpop/, /play/rap/) hands its pool to the tool as the focused lane
  // but opens in practice mode: the lane's required search field stays
  // mounted, so the tool's own sample stays playable on the first screen,
  // and the lane run starts from its chip in the run row below the tool.
  const bootRef = useRef(false);
  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    if (startPool) {
      setPool(startPool);
      return;
    }
    const name = new URLSearchParams(window.location.search).get("artist");
    if (name && name.trim()) void startArtistRun(name.trim());
  }, [startArtistRun, startPool, startRun]);

  const endRun = useCallback(() => {
    stopPlayback();
    setMode("practice");
    setPool(null);
    setArtistPool(null);
    setSongs([]);
    setSongIndex(0);
    setRunScore(0);
    setWrongs(0);
    setUnlock(SAMPLE.unlock);
    // Back in practice: restore the home page's opening example so its first
    // click still runs the sample instead of erroring on an empty field.
    setGuess(SAMPLE.guess);
    setRevealed(false);
    setResult(null);
    setResultKind(null);
    setError(null);
    setTrack(null);
    setResolvedFrom("");
    setPhase("idle");
  }, [stopPlayback]);

  const copyScore = useCallback(async () => {
    const text = `I scored ${formatPoints(runScore)} on Guess the Song in 0.1 Seconds — ${artistPool ?? (pool ? poolLabel(pool) : s.poolMix)} run. Beat that: ${window.location.origin}/`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }, [artistPool, pool, poolLabel, runScore, s]);

  const saveCard = useCallback((score: number, subtitle: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const styles = getComputedStyle(document.documentElement);
    const ink = styles.getPropertyValue("--text").trim() || "#1e1b18";
    const muted = styles.getPropertyValue("--text-muted").trim() || "#5d564d";
    const bg = styles.getPropertyValue("--background").trim() || "#f7f4ef";
    const accent = styles.getPropertyValue("--accent").trim() || "#d6336c";
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, canvas.width, 84);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 30px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText("Guess the Song in 0.1 Seconds", 32, 54);
    ctx.fillStyle = ink;
    ctx.font = "700 72px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText(formatPoints(score), 32, 208);
    ctx.fillStyle = muted;
    ctx.font = "400 22px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText(
      `${subtitle} · ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`,
      32,
      252,
    );
    ctx.fillStyle = accent;
    ctx.font = "400 20px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText(`Beat my score at ${window.location.origin}`, 32, 322);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "guess-the-song-score.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      trackEvent("export", { format: "png" });
    }, "image/png");
  }, [s]);

  const retry = useCallback(() => {
    const a = lastActionRef.current;
    if (!a) return;
    if (a.kind === "play") handlePlay();
    else if (a.kind === "check") void checkGuess();
    else if (a.kind === "run") void startRun(a.pool);
    else if (a.kind === "artist") void startArtistRun(a.artist);
    else if (a.kind === "next") void advance();
  }, [advance, checkGuess, handlePlay, startArtistRun, startRun]);

  // Tool-spec surfaces: the home tool is the guess-scorer; a lane page's tool
  // is the intro-player (pool select exposed) and carries the score-card strip.
  const capability = startPool ? "intro-player" : "guess-scorer";

  const bars = useMemo(() => waveBars(track ? track.title + track.artist : SAMPLE.query), [track]);
  const litBars = Math.max(1, Math.ceil((unlock / MAX_UNLOCK) * BARS));
  const playheadX = Math.min(479, (playPos / MAX_UNLOCK) * 480);
  const practiceReveal = mode === "practice" && track !== null;
  const showTrackRow = practiceReveal || revealed;

  return (
    <>
      <section
        className="player-card"
        data-capability={capability}
      data-operation="guess"
      data-instrument={capability}
        data-state={phase}
        data-error={phase === "error" && error ? error.code : undefined}
      >
        {mode === "run" && (
          <div className="run-status">
            <span className="run-status-song">{fill(s.songKOf5, { k: String(songIndex + 1), pool: artistPool ?? (pool ? poolLabel(pool) : s.poolMix) })}</span>
            <span className="run-status-score">{fill(s.runScoreLabel, { points: formatPoints(runScore) })}</span>
            <button type="button" className="text-link" onClick={endRun}>{s.endRun}</button>
          </div>
        )}

        <form noValidate onSubmit={(e) => { e.preventDefault(); void checkGuess(); }} className="pc-form">
          {startPool && (
            <div className="pc-field pool-field">
              <label className="field-label" htmlFor="gs-pool">{s.poolFieldLabel}</label>
              <select
                id="gs-pool"
                className="field select-field"
                data-tool-input="pool"
                value={pool ?? startPool}
                onChange={(e) => {
                  const p: PoolId = e.target.value === "chart" ? "mix" : (e.target.value as PoolId);
                  setPool(p);
                  void startRun(p);
                }}
              >
                <option value="chart">{s.poolMix}</option>
                <option value="kpop">{s.poolKpop}</option>
                <option value="rap">{s.poolRap}</option>
              </select>
            </div>
          )}
          {mode === "practice" && (
            <div className="pc-field">
              <label className="field-label" htmlFor="gs-query">{s.searchLabel}</label>
              <input
                id="gs-query"
                ref={queryInputRef}
                className="field"
                type="text"
                inputMode="search"
                autoComplete="off"
                data-tool-input="search-query"
                value={query}
                placeholder={s.searchPlaceholder}
                aria-describedby="gs-search-hint"
                onChange={(e) => setQuery(e.target.value)}
              />
              <p className="field-hint" id="gs-search-hint">{s.searchHint}</p>
            </div>
          )}

          <div className="pc-transport">
            <button
              type="button"
              className={"play-record" + (playing ? " is-playing" : "")}
              onClick={handlePlay}
              disabled={clipLoading}
              aria-label={playing ? s.pauseLabel : s.playLabel}
              aria-pressed={playing}
            >
              <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
                <g className={"play-face" + (playing ? " is-off" : "")}>
                  <path d="M23 16 L43 28 L23 40 Z" fill="currentColor" />
                </g>
                <g className={"play-face" + (playing ? "" : " is-off")}>
                  <rect x="20" y="17" width="6.5" height="22" rx="2" fill="currentColor" />
                  <rect x="31.5" y="17" width="6.5" height="22" rx="2" fill="currentColor" />
                </g>
              </svg>
              <span className="play-label">{playing ? s.pauseLabel : s.playLabel}</span>
            </button>
            <div className="wave-side">
              <div className="wave-strip">
                <svg className="wave-svg" viewBox="0 0 480 56" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                  {bars.map((amp, i) => {
                    const h = Math.round(amp * 44);
                    const y = Math.round((56 - h) / 2);
                    return (
                      <rect
                        key={i}
                        x={i * 10}
                        y={y}
                        width={6}
                        height={h}
                        rx={3}
                        className={i < litBars ? "wave-lit" : "wave-dim"}
                      />
                    );
                  })}
                  <rect className="wave-playhead" x="0" y="0" width="2" height="56" style={{ transform: `translateX(${playheadX}px)`, opacity: playing ? 1 : 0 }} />
                </svg>
              </div>
              <div className="pc-track-row">
                {showTrackRow && track ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="pc-artwork" src={track.artworkUrl} alt={`Album art for ${track.title}`} width={44} height={44} />
                    <span className="pc-track-name">{track.title} — {track.artist}</span>
                    <a className="text-link pc-store-link" href={track.storeUrl} target="_blank" rel="noopener noreferrer">{s.storeLink}</a>
                  </>
                ) : (
                  <span className="pc-track-name pc-track-unknown">{track ? s.trackHidden : s.trackPlaceholder}</span>
                )}
              </div>
              <p className="pc-store-note">{s.storeNote}</p>
            </div>
          </div>
          {clipLoading && <p className="pc-play-wait" role="status">{s.playWait}</p>}

          <div className="pc-field">
            <label className="field-label" htmlFor="gs-unlock">{s.unlockLabel}</label>
            <div className="unlock-row">
              <input
                id="gs-unlock"
                className="unlock-slider"
                type="range"
                min={MIN_UNLOCK}
                max={MAX_UNLOCK}
                step={0.1}
                data-tool-input="unlock-seconds"
                value={unlock}
                aria-valuetext={`${unlock} seconds`}
                onChange={(e) => setUnlock(parseFloat(e.target.value))}
              />
              <output className="unlock-output" htmlFor="gs-unlock" data-tool-output={startPool ? true : undefined}>{fill(s.unlockReadout, { s: String(unlock) })}</output>
              <button type="button" className="btn btn-secondary" onClick={() => setUnlock(unlock + 1)} disabled={unlock >= MAX_UNLOCK}>{s.plusOne}</button>
            </div>
          </div>

          <div className="pc-field">
            <label className="field-label" htmlFor="gs-guess">{s.guessLabel}</label>
            <input
              id="gs-guess"
              ref={guessInputRef}
              className="field"
              type="text"
              autoComplete="off"
              data-tool-input="guess"
              value={guess}
              placeholder={s.guessPlaceholder}
              onChange={(e) => { setGuess(e.target.value); if (guessError) setGuessError(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void checkGuess(); } }}
            />
            {guessError ? <p className="field-error" role="alert">{guessError}</p> : null}
          </div>

          <div className="capability-actions">
            <button
              type="button"
              className="btn btn-primary primary"
              data-primary
              data-jtbd-action
              onClick={() => void checkGuess()}
              aria-busy={phase === "working" ? true : undefined}
            >
              {phase === "working" ? s.checkWorking : s.checkReady}
            </button>
            {mode === "run" && (
              <button type="button" className="text-link" onClick={skipSong}>{s.skipSong}</button>
            )}
          </div>
        </form>

        <div className="result-region" data-tool-output={startPool ? undefined : true} aria-live="polite">
          {mode === "summary" ? (
            <div className="run-summary">
              <p className="run-summary-title">{s.runCompleteTitle}</p>
              <p className="score-line" key={runScore}>{fill(s.runTotalLine, { points: formatPoints(runScore) })}</p>
              {deviceBest !== null && <p className="score-line score-line-muted">{fill(s.deviceBestLine, { points: formatPoints(deviceBest) })}</p>}
              <p className="score-line score-line-muted">{s.runSavedLine}</p>
              <div className="run-summary-actions">
                <button type="button" className="btn btn-primary" onClick={() => (artistPool ? void startArtistRun(artistPool) : pool && void startRun(pool))}>{s.anotherRun}</button>
                <button type="button" className="text-link" onClick={endRun}>{s.backToPractice}</button>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="error-row" role="alert">
                  <span>{error.text}</span>
                  <button type="button" className="btn btn-secondary" onClick={retry}>{s.retry}</button>
                </div>
              )}
              {result && !error && (
                <p className={"verdict ticks " + (resultKind === "correct" ? "verdict-correct" : resultKind === "wrong" ? "verdict-wrong" : "verdict-skip")} key={result}>
                  {result}
                </p>
              )}
              {mode === "run" && resultKind === "correct" && (
                <button type="button" className="btn btn-primary btn-block" onClick={() => void advance()}>{s.nextSong}</button>
              )}
              {mode === "run" && resultKind === "skip" && (
                <button type="button" className="btn btn-primary btn-block" onClick={() => void advance()}>{s.nextSong}</button>
              )}
              {!result && !error && <p className="result-hint">{s.resultPending}</p>}
            </>
          )}
        </div>

        {/* The contract's result-moment offer: from the third round on, when the
            owner's payment keys are bound and this visitor has not bought. */}
        {pay.loaded && pay.keysBound && !pay.entitled && roundsDone >= 3 && (
          <OfferCard
            moment="result"
            offer={{ id: "adfree", tierId: "adfree", button: s.offerButton, terms: s.offerTerms, href: "/api/pay/checkout?plan=adfree" }}
            title={s.offerTitle}
            bullets={s.offerBullets}
            workaround={s.offerKeepFree}
          />
        )}

        <div className="pc-stats" data-capability="score-card" data-operation="share-card" data-state={statsOpen ? "success" : "idle"}>
          <button
            type="button"
            className="text-link pc-stats-toggle"
            aria-expanded={statsOpen}
            aria-controls="gs-stats"
            onClick={() => setStatsOpen((o) => !o)}
          >
            {s.statsShare}
          </button>
          {statsOpen && (
            <div className="pc-stats-panel" id="gs-stats" data-tool-output>
              <p className="pc-stats-line">{s.scoringLine}</p>
              {deviceBest !== null && (
                <p className="pc-stats-line pc-stats-soft">{fill(s.deviceBestLine, { points: formatPoints(deviceBest) })}</p>
              )}
              <p className="pc-stats-line pc-stats-soft">{s.runSavedLine}</p>
              <div className="pc-stats-actions">
                <a
                  className="btn btn-secondary"
                  href="#score-card"
                  download="guess-the-song-score.png"
                  onClick={(e) => {
                    e.preventDefault();
                    saveCard(mode === "practice" ? (deviceBest ?? 0) : runScore, mode === "practice" ? s.statsPracticeLabel : `${artistPool ?? (pool ? poolLabel(pool) : s.poolMix)} run`);
                  }}
                >
                  {s.downloadCard}
                </a>
                {mode !== "practice" && (
                  <button type="button" className="btn btn-secondary" onClick={() => void copyScore()}>{copied ? s.copied : s.copyScore}</button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {mode === "practice" && (
        <p className="sample-note" data-shipsite-sample>{s.sampleNote}</p>
      )}

    </>
  );
}
