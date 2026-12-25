import type { Settings } from '../../../progress/types';
import type { Advice } from '../../logic/advice';

/** What one kind of result puts on the screen. */
export interface ResultPage {
  /** What was played, and with what. */
  readonly title: readonly HTMLElement[];
  /** How it went, from the score down. */
  readonly story: readonly HTMLElement[];
  /** A finished step of the path is the news here, and stands above the score. */
  readonly isStepFirst?: true;
  /**
   * What to try next. A finished step of the path takes its place, because that has a next one. If
   * the match was for a step that is still open, what was missing takes it.
   */
  readonly advice: Advice | null;
  /** Null when there is nothing to list. */
  readonly bill: HTMLElement | null;
  /** How long the page counts and stamps, when that takes longer than usual. */
  readonly takesMs?: number;
  /** The words on the first button, when they are not "Play again". */
  readonly again?: HTMLElement;
  /** Another match worth playing, next to "Play again". */
  readonly other?: { readonly label: string; readonly change: Partial<Settings> };
}

/** The headline and the score. A screen reader says them together with the first button. */
export const TITLE_ID = 'result-title';
export const SCORE_ID = 'result-score';
