// The site's own words for things its code writes for a visitor: tool labels,
// states, errors, chrome words and form status lines. Pages pass
// uiStringsFor(language) into client tools as props; a client component never
// imports lib/site-config.

export type UiStrings = {
  // Player card
  searchLabel: string;
  searchPlaceholder: string;
  searchHint: string;
  guessLabel: string;
  guessPlaceholder: string;
  unlockLabel: string;
  unlockReadout: string; // "{s}s unlocked"
  plusOne: string;
  playLabel: string;
  pauseLabel: string;
  replayLabel: string;
  playWait: string;
  checkReady: string;
  checkNoGuess: string;
  checkWorking: string;
  resultLabel: string;
  resultPending: string;
  runResultLabel: string;

  // Verdicts
  verdictCorrect: string;
  verdictWrong: string;
  practiceCorrect: string; // "Correct — {title} by {artist}. {points} points at {s}s."
  practiceWrong: string; // "Not it. −500. Song score: {points}. Unlock more audio and try again."
  runCorrect: string; // "Correct — {title} by {artist}. {points} points. Song {k} of 5."
  runWrong: string; // "Not it. −500. Song score: {points}. Unlock more audio and try again."
  skipLine: string; // "Skipped — {title} by {artist}. 0 points. Song {k} of 5."
  songScoreLabel: string;
  runScoreLabel: string;

  // Runs and entry points
  runChipLabel: string;
  poolMix: string;
  poolRap: string;
  poolKpop: string;
  guessEmpty: string;
  saveCard: string;
  startingRun: string;
  songKOf5: string; // "Song {k} of 5 · {pool}"
  endRun: string;
  skipSong: string;
  nextSong: string; // "Next song"
  trackHidden: string; // "Title hidden until you guess"
  trackPlaceholder: string;
  runCompleteTitle: string;
  runTotalLine: string; // "Total: {points} points"
  runSavedLine: string;
  deviceBestLine: string; // "Best on this device: {points} points"
  copyScore: string;
  copied: string;
  anotherRun: string;
  backToPractice: string;

  // Store attribution (sits beside every clip)
  storeLink: string;
  storeNote: string;

  // Opening example
  sampleNote: string;

  // Honest failure states
  errSearchFail: string;
  errNoPreview: string;
  errAudio: string;
  retry: string;

  // Chrome
  skip: string;
  menuOpen: string;
  headerCta: string;
  menuClose: string;

  // Contact form
  messageLabel: string;
  emailLabel: string;
  emailPlaceholder: string;
  send: string;
  sending: string;
  statusOk: string;
  statusErr: string;
  statusEmpty: string;
  comingSoon: string;
  freeCta: string;
  recommended: string;
  toolBandTitle: string;
  lastUpdated: string;
};

const en: UiStrings = {
  searchLabel: "Search songs",
  searchPlaceholder: "Song or artist — try “Blinding Lights”",
  searchHint: "Any song or artist on Apple Music",
  guessLabel: "Your guess",
  guessPlaceholder: "Name the title or artist",
  unlockLabel: "Unlocked seconds",
  unlockReadout: "{s}s unlocked",
  plusOne: "+1s",
  playLabel: "Play the clip",
  pauseLabel: "Pause",
  replayLabel: "Play the clip again",
  playWait: "Finding the clip — one moment",
  checkReady: "Lock in guess",
  checkNoGuess: "Type a guess first",
  checkWorking: "Listening…",
  resultLabel: "Run result",
  resultPending: "Press play, take your guess, then lock it in.",
  runResultLabel: "Run result",

  verdictCorrect: "Correct",
  verdictWrong: "Not it",
  practiceCorrect: "Correct — {title} by {artist}. {points} points at {s}s.",
  practiceWrong: "Not it. −500. Song score: {points}. Unlock more audio and try again.",
  runCorrect: "Correct — {title} by {artist}. {points} points. Song {k} of 5.",
  runWrong: "Not it. −500. Song score: {points}. Unlock more audio and try again.",
  skipLine: "Skipped — {title} by {artist}. 0 points. Song {k} of 5.",
  songScoreLabel: "Song score",
  runScoreLabel: "Run score",

  runChipLabel: "Or start a run",
  poolMix: "Chart mix",
  poolRap: "Rap",
  poolKpop: "K-pop",
  guessEmpty: "Type your guess first",
  saveCard: "Save score card",
  startingRun: "Drawing 5 songs…",
  songKOf5: "Song {k} of 5 · {pool}",
  endRun: "End run",
  skipSong: "Skip this song",
  nextSong: "Next song",
  trackHidden: "Title hidden until you guess",
  trackPlaceholder: "Press play to load a real charting hit",
  runCompleteTitle: "Run complete",
  runTotalLine: "Total: {points} points",
  runSavedLine: "Saved on this device; clears after 7 days.",
  deviceBestLine: "Best on this device: {points} points",
  copyScore: "Copy score",
  copied: "Copied — go beat your friends",
  anotherRun: "Start another run",
  backToPractice: "Guess another song",

  storeLink: "View on Apple Music",
  storeNote: "Official 30-second preview via Apple's iTunes Search API",
  sampleNote: "Sample loaded: “Blinding Lights” by The Weeknd. Press play, guess, lock in.",
  errSearchFail: "Couldn't reach Apple's song search. Check your connection, then press Retry.",
  errNoPreview: "No official preview found for that search. Try another spelling or song.",
  errAudio: "This browser blocked audio playback — press play again.",
  retry: "Retry",

  skip: "Skip to content",
  menuOpen: "Menu",
  headerCta: "Play free",
  menuClose: "Close",

  messageLabel: "Your message",
  emailLabel: "Your email",
  emailPlaceholder: "you@example.com",
  send: "Send message",
  sending: "Sending…",
  statusOk: "Stored — thank you. Replies go to {email}.",

  // Pages' own code-written labels (plan badges, doc dates, contact tool band).
  comingSoon: "Coming soon",
  freeCta: "Play free",
  recommended: "Recommended",
  toolBandTitle: "Guess a song while you're here",
  lastUpdated: "Last updated",
  statusErr: "Couldn't store your message. Please try again.",
  statusEmpty: "Write a message and your email first.",
};

export function uiStringsFor(language: string): UiStrings {
  // English is the site's only locale; the shape is here so later locales slot in.
  return en;
}

export default en;
