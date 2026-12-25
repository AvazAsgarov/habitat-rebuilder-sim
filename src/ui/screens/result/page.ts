import type { Settings } from '../../../progress/types';

/** What one kind of result puts on the screen. */
export interface ResultPage {
  /** From the title down to the advice. */
  readonly story: readonly HTMLElement[];
  /** Null when there is nothing to list. */
  readonly bill: HTMLElement | null;
  /** Another match worth playing, next to "Play again". */
  readonly other?: { readonly label: string; readonly change: Partial<Settings> };
}

/** The headline and the score. A screen reader says them together with the first button. */
export const TITLE_ID = 'result-title';
export const SCORE_ID = 'result-score';
