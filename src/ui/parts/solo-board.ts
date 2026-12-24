/** The scoreboard of a match without an opponent: score, clock, penalties. */
import type { ModeDefinition, SessionStatus } from '../../modes/types';
import { createClock } from './clock';
import { el, onChange } from './dom';
import { createScore } from './numbers';

export interface Board {
  readonly element: HTMLElement;
  start(mode: ModeDefinition): void;
  update(status: SessionStatus): void;
}

export function createSoloBoard(): Board {
  const clock = createClock();
  const score = createScore('Score if it ended now', 'now', true);
  const paid = createScore('Penalties so far', 'penalties', false);
  const setPaid = onChange((points: number) =>
    paid.element.classList.toggle('has-penalties', points < 0),
  );
  const element = el('div', { class: 'scoreboard' }, score.element, clock.element, paid.element);
  return {
    element,
    start({ seconds }) {
      element.classList.toggle('no-clock', seconds === null);
      clock.reset(seconds);
      score.reset();
      paid.reset();
      setPaid(0);
    },
    update(status) {
      clock.update(status);
      const own = status.scores[status.robot.team];
      score.set(own?.total ?? 0);
      paid.set(own?.playPenalties ?? 0);
      setPaid(own?.playPenalties ?? 0);
    },
  };
}
