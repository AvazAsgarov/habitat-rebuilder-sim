/** The match as a tape measure, with a flag for everything that was judged. */
import { clockAt, marksOf, shareOf } from '../../logic/time-line';
import { el, onChange, svg } from '../../parts/dom';
import type { Call, Judgement } from '../../../modes/judging';
import type { JudgeState } from '../../types';
import { linesOf, signOf } from './watching';

const percent = (share: number): string => `${(share * 100).toFixed(3)}%`;

export function createJudgeTape() {
  let match = { start: 0, end: 1 };
  let calls: readonly Call[] = [];
  const scale = el('div', { class: 'reel-scale', 'aria-hidden': 'true' });
  const flags = el('div', { class: 'judge-flags', 'aria-hidden': 'true' });
  /** The computer has not played this part yet. */
  const ahead = el('i', { class: 'judge-ahead' });
  const head = el('i', { class: 'reel-head' });
  const setJudgement = onChange((judgement: Judgement) =>
    flags.replaceChildren(
      ...linesOf(calls, judgement).map(({ kind, time }) => {
        const sign = signOf(kind);
        sign.style.left = percent(shareOf(time, match));
        return sign;
      }),
    ),
  );
  return {
    element: el('div', { class: 'reel judge-reel' }, scale, ahead, flags, head),
    open(seconds: number) {
      match = { start: 0, end: seconds };
      const marks = marksOf(match, seconds);
      const lines = marks.map(({ at, label }) => `M${(at * 1000).toFixed(1)} 0V${label ? 5 : 3}`);
      scale.replaceChildren(
        svg(
          `<svg viewBox="0 0 1000 10" preserveAspectRatio="none"><path d="${lines.join('')}"/></svg>`,
        ),
        ...marks.flatMap(({ at, label }) =>
          label ? el('b', { style: `left: ${percent(at)}` }, clockAt(at * seconds, seconds)) : [],
        ),
      );
    },
    draw({ time, calls: made, judgement, known }: JudgeState) {
      calls = made;
      setJudgement(judgement);
      head.style.left = percent(shareOf(time, match));
      ahead.style.left = percent(shareOf(Math.min(known, match.end), match));
    },
  };
}
