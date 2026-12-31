"use client";

// The daily challenge (/daily/): one song per UTC calendar date, drawn by the
// date from the same chart pool as a run — no randomness in the draw — and one
// attempt per visitor per day, kept on this device. The play card reuses the
// home tool's transport (record button, wave strip, unlock row) so both tools
// read as one instrument; the guess field and the primary button follow the
// one-path rule: not ready says what it waits for, ready is the verb "Guess".
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MIN_UNLOCK, MAX_UNLOCK,
  dailyDateKey, drawDaily, judgeGuess, songPoints, formatPoints, searchTrack,
  isGuessSongError,
  type Track,
} from "@/lib/guess-song";
import type { UiStrings } from "@/lib/ui-strings";
import { track as trackEvent } from "@/lib/shipsite-events";
import { OfferCard } from "@/components/Paywall";
import { usePayState } from "@/lib/use-pay-status";

const BARS = 48;
const DAILY_STATE_KEY = "gs-daily-v1";
const DAILY_PICK_KEY = "gs-daily-pick-v1";

type DailyState = {
  date: string;
  correct: boolean;
  points: number;
  unlock: number;
  guess: string;
  title: string;
  artist: string;
};

type Phase = "working" | "idle" | "result" | "error";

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

/** "2027-01-05" → "Jan 5, 2027", read in UTC so the label never drifts. */
function prettyDate(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
}

export default function DailyTool({ strings: s }: { strings: UiStrings }) {
  const [dateKey, setDateKey] = useState("");
  const [track, setTrack] = useState<Track | null>(null);
  const [phase, setPhase] = useState<Phase>("working");
  const [playing, setPlaying] = useState(false);
  const [clipLoading, setClipLoading] = useState(false);
  const [unlock, setUnlock] = useState(MIN_UNLOCK);
  const [playPos, setPlayPos] = useState(0);
  const [guess, setGuess] = useState("");
  const [guessError, setGuessError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<DailyState | null>(null);
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const pay = usePayState();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const unlockRef = useRef(MIN_UNLOCK);
  const guessInputRef = useRef<HTMLInputElement | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    unlockRef.current = unlock;
  }, [unlock]);

  const fail = useCallback(
    (e: unknown) => {
      const code = isGuessSongError(e) ? e.code : "search_fail";
      setError({ code, text: s.errSearchFail });
      setPhase("error");
    },
    [s],
  );

  /** Draw today's song once per load: a spent day restores its saved card, a
   * fresh day resolves the date's pick (cached on this device) into a track. */
  const resolveDay = useCallback(async () => {
    const day = dailyDateKey();
    setDateKey(day);
    setError(null);
    setGuessError(null);
    // Already played today: the saved result is the day's state.
    try {
      const raw = window.localStorage.getItem(DAILY_STATE_KEY);
      if (raw) {
        const st = JSON.parse(raw) as DailyState;
        if (st.date === day) {
          setAttempt(st);
          setPhase("result");
          return;
        }
      }
    } catch { /* storage unavailable */ }
    setPhase("working");
    let query: string | null = null;
    try {
      const raw = window.localStorage.getItem(DAILY_PICK_KEY);
      if (raw) {
        const pick = JSON.parse(raw) as { date: string; query: string };
        if (pick.date === day && pick.query) query = pick.query;
      }
    } catch { /* storage unavailable */ }
    setClipLoading(true);
    try {
      if (!query) {
        const entry = await drawDaily();
        query = entry.query;
        try {
          window.localStorage.setItem(DAILY_PICK_KEY, JSON.stringify({ date: day, query }));
        } catch { /* storage unavailable */ }
      }
      const t = await searchTrack(query);
      setTrack(t);
      setPhase("idle");
    } catch (e) {
      fail(e);
    } finally {
      setClipLoading(false);
    }
  }, [fail]);

  useEffect(() => {
    void resolveDay();
  }, [resolveDay]);

  const ensureAudio = useCallback(() => {
    if (audioRef.current) return;
    const a = new Audio();
    a.preload = "auto";
    a.addEventListener("timeupdate", () => {
      if (a.currentTime >= unlockRef.current && !a.paused) {
        a.pause();
        setPlaying(false);
      }
    });
    audioRef.current = a;
  }, []);

  const handlePlay = useCallback(() => {
    ensureAudio();
    const el = audioRef.current;
    if (playing) {
      // The clip auto-pauses at the unlock threshold, so the element's paused
      // flag is an unreliable toggle signal: follow the React state instead.
      el?.pause();
      setPlaying(false);
      return;
    }
    if (!el || !track) return;
    if (el.src !== track.previewUrl) el.src = track.previewUrl;
    try { el.currentTime = 0; } catch { /* not seekable yet */ }
    setPlayPos(0);
    el.play()
      .then(() => setPlaying(true))
      .catch(() => {
        setError({ code: "audio_blocked", text: s.errAudio });
        setPhase("error");
      });
  }, [ensureAudio, playing, s, track]);

  // The playhead follows the element while it plays; the clip auto-pauses at
  // the unlock threshold, so this effect ends with the playback.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const el = audioRef.current;
      if (el) setPlayPos(el.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  /** The day's one attempt: an empty field answers with a hint and burns
   * nothing; a real guess is judged once, saved, and the day is settled. */
  const lockGuess = useCallback(() => {
    if (busyRef.current || attempt) return;
    const text = guess.trim();
    if (!text) {
      setGuessError(s.guessEmpty);
      guessInputRef.current?.focus();
      return;
    }
    if (!track) return;
    busyRef.current = true;
    setError(null);
    const pts = songPoints(unlock, 0);
    const correct = judgeGuess(text, track);
    const st: DailyState = {
      date: dateKey,
      correct,
      points: correct ? pts : 0,
      unlock,
      guess: text,
      title: track.title,
      artist: track.artist,
    };
    try {
      window.localStorage.setItem(DAILY_STATE_KEY, JSON.stringify(st));
    } catch { /* storage unavailable */ }
    setAttempt(st);
    setPhase("result");
    audioRef.current?.pause();
    setPlaying(false);
    busyRef.current = false;
  }, [attempt, dateKey, guess, s, track, unlock]);

  /** The shareable daily result card: date and outcome only — no title, no
   * artist, so a friend who has not played today is not spoiled. */
  const saveCard = useCallback(() => {
    if (!attempt) return;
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
    ctx.fillText(fill(s.dailyCardHeading, { date: prettyDate(attempt.date) }), 32, 54);
    ctx.fillStyle = attempt.correct ? accent : ink;
    ctx.font = "700 72px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText(attempt.correct ? s.dailyCardGot : s.dailyCardMissed, 32, 208);
    ctx.fillStyle = muted;
    ctx.font = "400 24px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText(
      attempt.correct
        ? fill(s.dailyCardPoints, { points: formatPoints(attempt.points), s: String(attempt.unlock) })
        : s.dailyCardTomorrow,
      32,
      252,
    );
    ctx.fillStyle = accent;
    ctx.font = "400 20px 'Atkinson Hyperlegible', system-ui, sans-serif";
    ctx.fillText(fill(s.dailyCardPlay, { origin: window.location.origin }), 32, 322);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "guess-the-song-daily.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      trackEvent("export", { format: "png" });
    }, "image/png");
  }, [attempt, s]);

  const copyResult = useCallback(async () => {
    if (!attempt) return;
    const line = attempt.correct
      ? fill(s.dailyShareGot, { date: prettyDate(attempt.date), points: formatPoints(attempt.points), s: String(attempt.unlock) })
      : fill(s.dailyShareMiss, { date: prettyDate(attempt.date) });
    const text = `${line} ${fill(s.dailySharePlay, { origin: window.location.origin })}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }, [attempt, s]);

  const bars = useMemo(() => waveBars(track ? track.title + track.artist : dateKey || "daily"), [track, dateKey]);
  const litBars = Math.max(1, Math.ceil((unlock / MAX_UNLOCK) * BARS));
  const playheadX = Math.min(479, (playPos / MAX_UNLOCK) * 480);
  const revealed = attempt !== null;

  return (
    <section
      className="player-card"
      data-capability="daily-challenge"
      data-operation="tool-spec"
      data-state={phase}
      data-error={phase === "error" && error ? error.code : undefined}
    >
      <div className="run-status">
        <span className="run-status-song">
          {dateKey ? fill(s.dailyToday, { date: prettyDate(dateKey) }) : s.dailyWorking}
        </span>
        <span className="run-status-score">{s.dailyChip}</span>
      </div>

      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); lockGuess(); }}
        className="pc-form"
      >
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
              {revealed && track ? (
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
          <label className="field-label" htmlFor="gd-unlock">{s.unlockLabel}</label>
          <div className="unlock-row">
            <output className="unlock-output">{fill(s.unlockReadout, { s: String(unlock) })}</output>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setUnlock(Math.min(MAX_UNLOCK, unlock + 1))}
              disabled={unlock >= MAX_UNLOCK}
            >
              {s.plusOne}
            </button>
          </div>
        </div>

        {!attempt && (
          <div className="pc-field">
            <label className="field-label" htmlFor="gd-guess">{s.guessLabel}</label>
            <input
              id="gd-guess"
              ref={guessInputRef}
              className="field"
              type="text"
              autoComplete="off"
              data-tool-input="guess"
              value={guess}
              placeholder={s.dailyGuessPlaceholder}
              onChange={(e) => { setGuess(e.target.value); if (guessError) setGuessError(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lockGuess(); } }}
            />
            {guessError ? <p className="field-error" role="alert">{guessError}</p> : null}
          </div>
        )}

        {!attempt && (
          <div className="capability-actions">
            <button
              type="button"
              className="btn btn-primary primary"
              data-primary
              data-jtbd-action
              onClick={() => lockGuess()}
              aria-disabled={phase === "working" ? true : undefined}
            >
              {phase === "working" ? s.dailyWorking : s.dailyGuessButton}
            </button>
          </div>
        )}
      </form>

      <div className="result-region" data-tool-output aria-live="polite">
        {error && (
          <div className="error-row" role="alert">
            <span>{error.text}</span>
            <button type="button" className="btn btn-secondary" onClick={() => void resolveDay()}>{s.retry}</button>
          </div>
        )}
        {attempt && !error && (
          <div className="daily-result" key={attempt.date}>
            <p className={"verdict ticks " + (attempt.correct ? "verdict-correct" : "verdict-wrong")}>
              {attempt.correct
                ? fill(s.dailyWin, { title: attempt.title, artist: attempt.artist, points: formatPoints(attempt.points), s: String(attempt.unlock) })
                : fill(s.dailyMiss, { title: attempt.title, artist: attempt.artist })}
            </p>
            <p className="result-hint">{s.dailySpent}</p>
            <div className="run-summary-actions">
              <button type="button" className="btn btn-secondary" onClick={saveCard}>{s.dailySaveCard}</button>
              <button type="button" className="btn btn-secondary" onClick={() => void copyResult()}>
                {copied ? s.dailyCopied : s.dailyCopyResult}
              </button>
            </div>
          </div>
        )}
        {!attempt && !error && phase === "idle" && <p className="result-hint">{s.resultPending}</p>}
        {!attempt && !error && phase === "working" && <p className="result-hint">{s.dailyWorking}</p>}
      </div>

      {/* The contract's second offer moment: the daily challenge's completion
          state, shown only once the payment keys are bound and unbought. */}
      {pay.loaded && pay.keysBound && !pay.entitled && attempt && (
        <OfferCard
          moment="result"
          offer={{ id: "adfree", tierId: "adfree", button: s.offerButton, terms: s.offerTerms, href: "/api/pay/checkout?plan=adfree" }}
          title={s.offerTitle}
          bullets={s.offerBullets}
          workaround={s.offerKeepFree}
        />
      )}
    </section>
  );
}
