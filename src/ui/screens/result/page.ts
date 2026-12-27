import type { Settings } from '../../../progress/types';
import type { Advice } from '../../logic/advice';
import { COUNT_MS } from '../../parts/count-up';
import { reducedMotion } from '../../parts/dom';

/** What one kind of result puts on the screen. Null stands for a part that has nothing to say. */
export interface ResultPage {
  /** What was played, and with what. */
  readonly title: readonly (HTMLElement | null)[];
  /** How it went, from the score down. */
  readonly story: readonly (HTMLElement | null)[];
  /** A finished step of the path is the news here, and stands above the score. */
  readonly isStepFirst?: true;
  /**
   * What to try next. If the match was for a step of the path that is still open, what was missing
   * takes its place.
   */
  readonly advice: Advice | null;
  /** Null when there is nothing to list. */
  readonly bill: HTMLElement | null;
  /** The words on the button that opens the list, when they are not "All points". */
  readonly billTitle?: string;
  /** How long the page counts and stamps, when that takes longer than usual. */
  readonly takesMs?: number;
  /** What the first button does instead of playing again. That is then the second one. */
  readonly next?: { readonly label: string; start(): void };
  /** Another match worth playing, next to "Play again". */
  readonly other?: { readonly label: string; readonly change: Partial<Settings> } | undefined;
}

/** The headline and the score. A screen reader says them together with the first button. */
export const TITLE_ID = 'result-title';
export const SCORE_ID = 'result-score';

/** From one star to the next. The animations are in drill-result.css. */
const STAR_MS = 250;
/** Until the number of a drill has been counted and its last star is stamped. */
export const stampsMs = (stars: number): number =>
  reducedMotion() ? 0 : COUNT_MS + (stars + 1) * STAR_MS;
