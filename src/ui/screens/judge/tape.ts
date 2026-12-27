/** The match as a tape measure, with a flag for everything that was judged. */
import { shareOf } from '../../logic/time-line';
import { el, onChange } from '../../parts/dom';
import { createReelScale, percent } from '../../parts/reel-scale';
import type { Call, Judgement } from '../../../modes/judging';
import type { JudgeState } from '../../types';
import { linesOf, signOf } from './watching';

export function createJudgeTape() {
  let match = { start: 0, end: 1 };
  let calls: readonly Call[] = [];
  const scale = createReelScale();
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
    element: el('div', { class: 'reel judge-reel' }, scale.element, ahead, flags, head),
    open(seconds: number) {
      match = { start: 0, end: seconds };
      scale.draw(match, seconds);
    },
    draw({ time, calls: made, judgement, known }: JudgeState) {
      calls = made;
      setJudgement(judgement);
      head.style.left = percent(shareOf(time, match));
      ahead.style.left = percent(shareOf(Math.min(known, match.end), match));
    },
  };
}
