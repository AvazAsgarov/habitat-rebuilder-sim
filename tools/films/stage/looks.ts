/** Style rules for films: what a player needs on the screen and a film does not. */

/**
 * Keys, camera and pause are for players, not for a film. And a film needs larger letters: in the
 * README it is less than half as wide.
 */
export const ONLY_NEWS = `:root { font-size: 36px }
  :is(.key-help, .key-hint, .tools, .counters, .message) { visibility: hidden }`;

/** The card of a penalty is wide. In smaller letters it leaves both robots free. */
export const ONLY_CARD = `${ONLY_NEWS} :root { font-size: 28px }`;

/**
 * Of the replay only the word, the score and the card stay. The list and the buttons take no room, so
 * the camera puts the spot into the middle.
 */
export const ONLY_RULING = `:root { font-size: 34px }
  .replay { grid-template: auto minmax(0, 1fr) 0 / minmax(0, 1fr) 0 }
  .replay :is(.scenes, .deck) { width: 0; height: 0; margin: 0; padding: 0; overflow: hidden }
  .replay :is(.scenes, .deck, .spot-keys) { visibility: hidden }`;

/** Of the display of a first match the points and the line that says what to do. */
export const LARGE_LINE = `:root { font-size: 30px }
  :is(.key-help, .key-hint) { display: none }
  :is(.tools, .counters) { visibility: hidden }
  .match-bottom { bottom: 130px }`;

/** The page of the tournament, large enough to be read in a small film. */
export const LARGE_PAGE = `:root { font-size: 26px }
  .day-note, .back, .day-others { visibility: hidden }`;

/** Of the strategy lab the curves and the three plans. */
export const ONLY_CURVES = `:root { font-size: 26px }
  .lab-choices, .lab-words, .plan-watch, .back { display: none }`;

/** Of the referee's screen the match, the question and the answer. */
export const ONLY_CALLS = ':root { font-size: 26px }';
