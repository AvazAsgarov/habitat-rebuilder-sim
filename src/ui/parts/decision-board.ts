/** The board of a drill in points: what this run has won, the clock, and the best run so far. */
import type { SessionStatus } from '../../modes';
import { formatChange } from '../logic/format';
import { createClock } from './clock';
import { el } from './dom';
import type { DrillBoard } from './drill-board';
import { createScore } from './numbers';

export function createDecisionBoard(): DrillBoard {
  const clock = createClock();
  const won = createScore('', 'now', formatChange);
  const best = createScore('Your best', 'best', formatChange);
  return {
    element: el(
      'div',
      { class: 'scoreboard', hidden: true },
      won.element,
      clock.element,
      best.element,
    ),
    start(mode) {
      won.name(mode.drill!.measure.label);
      won.reset();
      clock.reset(mode.seconds);
      best.clear();
    },
    update(status: SessionStatus) {
      clock.update(status);
      won.set(status.drill?.value ?? 0);
    },
    setBest(run) {
      if (run) best.set(run.value);
      else best.clear();
    },
    // Nobody races for points.
    setGap() {},
  };
}
