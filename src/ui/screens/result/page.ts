import type { Settings } from '../../../progress/types';

/** What one kind of result puts on the screen. */
export interface ResultPage {
  /** From the title down. */
  readonly story: readonly HTMLElement[];
  /** What to try next. A finished step of the path takes its place, because that has a next one. */
  readonly advice: HTMLElement | null;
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
