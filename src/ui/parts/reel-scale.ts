/** The lines and numbers of a tape measure that shows the time of a match. */
import type { Span } from '../../modes/clips';
import { marksOf } from '../logic/time-line';
import { el, svg } from './dom';

/** Where something lies on the tape, for a share of it from 0 to 1. */
export const percent = (share: number): string => `${(share * 100).toFixed(3)}%`;

export function createReelScale() {
  const element = el('div', { class: 'reel-scale', 'aria-hidden': 'true' });
  return {
    element,
    /** `seconds`: how long the match takes. Null counts up, for a match without a clock. */
    draw(recorded: Span, seconds: number | null): void {
      const marks = marksOf(recorded, seconds);
      const lines = marks.map(({ at, label }) => `M${(at * 1000).toFixed(1)} 0V${label ? 5 : 3}`);
      element.replaceChildren(
        svg(
          `<svg viewBox="0 0 1000 10" preserveAspectRatio="none"><path d="${lines.join('')}"/></svg>`,
        ),
        ...marks.flatMap(({ at, label }) =>
          label ? el('b', { style: `left: ${percent(at)}` }, label) : [],
        ),
      );
    },
  };
}
