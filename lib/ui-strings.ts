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

  // Ad-Free offer card (paywall moment "result") and the pricing page's buy control.
  offerTitle: string;
  offerBullets: string[];
  offerButton: string;
  offerTerms: string;
  offerKeepFree: string;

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

  // Daily challenge
  dailyToday: string; // "Today's song · {date}"
  dailyChip: string; // "One attempt a day"
  dailyWorking: string;
  dailyGuessPlaceholder: string;
  dailyGuessButton: string;
  dailySpent: string;
  dailyWin: string; // "Got it — {title} by {artist}. {points} points at {s}s."
  dailyMiss: string; // "Not today's song. It was {title} by {artist}."
  dailySaveCard: string;
  dailyCopyResult: string;
  dailyCopied: string;
  dailyCardHeading: string; // "Guess the Song Daily — {date}"
  dailyCardGot: string;
  dailyCardMissed: string;
  dailyCardPoints: string; // "{points} points at {s}s"
  dailyCardPlay: string; // "Play today's song at {origin}"
  dailyCardTomorrow: string; // "Come back tomorrow for a new song"
  dailyShareGot: string; // share line, correct
  dailyShareMiss: string; // share line, missed
  dailySharePlay: string; // "Play today's song: {origin}"

  // Chrome
  skip: string;
  menuOpen: string;
  // Header account area (chrome words; AccountArea takes them as props).
  signInLabel: string;
  signOutLabel: string;
  accountMenuLabel: string;
  comingSoonLabel: string;
  manageLabel: string;
  googleLabel: string;
  planLine: string; // "Plan: {plan}"
  headerCta: string;
  menuClose: string;

  // Contact form
  messageLabel: string;
  emailLabel: string;
  poolSearchLabel: string;
  poolSearchPlaceholder: string;
  poolRowsAll: string;
  poolRowsMatch: string;
  poolNoMatch: string;
  scoreCurveCaption: string;
  scoreCurveAria: string;
  costsCaption: string;
  costsAria: string;
  endToolLead: string;
  directMailLead: string;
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

  // Tool-spec surfaces
  poolFieldLabel: string;
  statsShare: string;
  statsTitle: string;
  scoringLine: string;
  downloadCard: string;
  statsPracticeLabel: string;
  closingAction: string;
  faqTitle: string;
};

const en: UiStrings = {
  searchLabel: "Search songs",
  searchPlaceholder: "Song or artist — try “Blinding Lights”",
  searchHint: "Any song or artist on Apple Music",
  guessLabel: "Your guess",
  guessPlaceholder: "Type song title or artist…",
  unlockLabel: "Unlocked seconds",
  unlockReadout: "{s}s unlocked",
  plusOne: "+1s",
  playLabel: "Play clip",
  pauseLabel: "Pause",
  replayLabel: "Play the clip again",
  playWait: "Finding the clip — one moment",
  checkReady: "Guess",
  closingAction: "Play a five-song run",
  faqTitle: "FAQ",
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

  // Daily challenge
  dailyToday: "Today's song · {date}",
  dailyChip: "One attempt a day",
  dailyWorking: "Picking today's song…",
  dailyGuessPlaceholder: "Type song title or artist…",
  dailyGuessButton: "Guess",
  dailySpent: "You've used today's one attempt — come back tomorrow for a new song.",
  poolFieldLabel: "Song pool",
  statsShare: "Stats & Share",
  statsTitle: "Stats & share",
  scoringLine: "Each song starts at 10,000 points — minus 1,000 per full second unlocked, minus 500 per wrong guess.",
  downloadCard: "Download card",
  statsPracticeLabel: "Best on this device",
  dailyWin: "Got it — {title} by {artist}. {points} points at {s}s.",
  dailyMiss: "Not today's song. It was {title} by {artist}.",
  dailySaveCard: "Save result card",
  dailyCopyResult: "Copy result",
  dailyCopied: "Copied — challenge a friend",
  dailyCardHeading: "Guess the Song Daily — {date}",
  dailyCardGot: "Got it",
  dailyCardMissed: "Missed today",
  dailyCardPoints: "{points} points at {s}s",
  dailyCardTomorrow: "Come back tomorrow for a new song",
  dailyCardPlay: "Play today's song at {origin}",
  dailyShareGot: "Guess the Song Daily {date}: got it — {points} points at {s}s.",
  dailyShareMiss: "Guess the Song Daily {date}: missed today.",
  dailySharePlay: "Play today's song: {origin}",
  skip: "Skip to content",
  menuOpen: "Menu",
  headerCta: "Play free",
  menuClose: "Close",

  messageLabel: "Your message",
  emailLabel: "Your email, so we can reply",
  poolSearchLabel: "Filter the pool",
  poolSearchPlaceholder: "Artist, genre or tier",
  poolRowsAll: "{total} rows in the pool",
  poolRowsMatch: "{shown} of {total} rows match “{query}”",
  poolNoMatch: "No match. Clear the filter or try another spelling.",
  scoreCurveCaption: "Points kept per song as the clip unlocks (the game's own scoring; each wrong guess costs 500 more).",
  scoreCurveAria: "Step chart of points kept per song: 10,000 at a 0.1-second clip, 5,000 at 5 seconds, 0 at 10 seconds.",
  costsCaption: "What one decision costs on a song worth 10,000 points.",
  costsAria: "Bar chart: a full clip is worth 10,000 points, unlocking one second leaves 9,000, one wrong guess leaves 9,500.",
  endToolLead: "Ready to try these?",
  directMailLead: "Prefer direct email? Write to",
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

  // Header account area.
  signInLabel: "Sign in",
  signOutLabel: "Sign out",
  accountMenuLabel: "Account",
  comingSoonLabel: "Sign-in coming soon",
  manageLabel: "Manage plan",
  googleLabel: "Continue with Google",
  planLine: "Plan: {plan}",

  // Ad-Free offer (paywall moment "result"; the contract's one-time purchase).
  offerTitle: "Three songs in — lose the ads?",
  offerBullets: [
    "No ads between rounds, below results, or anywhere on Tenthsong",
    "One payment of $6.99 — yours forever, not a subscription",
    "Every mode stays yours: daily, K-pop, rap, artist runs",
  ],
  offerButton: "Remove ads — $6.99 once",
  offerTerms: "One-time payment. No subscription.",
  offerKeepFree: "Or keep playing free — every mode stays free with ads.",
};

export function uiStringsFor(language: string): UiStrings {
  // English is the site's only locale; the shape is here so later locales slot in.
  return en;
}

export default en;
