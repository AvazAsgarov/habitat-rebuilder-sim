/**
 * The scoreboard for two teams. It hangs where the field does the same: blue on the left, red on the
 * right, and each team's containers in the order in which they stand at the wall.
 */
import type { TeamScore } from '../../rules/types';
import { TEAMS, type Team } from '../../spec/field';
import { penaltiesOf } from '../logic/bill';
import { formatPoints } from '../logic/format';
import { NO_TREES, treesOf } from '../logic/trees';
import { createClock } from './clock';
import { el, onChange } from './dom';
import { createScore } from './numbers';
import type { Board } from './solo-board';
import { createTreeRow } from './tree-row';

export interface DuelBoard extends Board {
  /** Who drives for which team; the names stand above the scores. */
  setNames(names: Readonly<Record<Team, string>>): void;
}

export function createDuelBoard(): DuelBoard {
  const clock = createClock();
  const sides = { blue: createSide('blue'), red: createSide('red') };
  const setAhead = onChange((ahead: Team | null) => {
    for (const team of TEAMS) sides[team].element.classList.toggle('is-ahead', team === ahead);
  });
  return {
    element: el(
      'div',
      { class: 'scoreboard duel' },
      sides.blue.element,
      clock.element,
      sides.red.element,
    ),
    setNames(names) {
      for (const team of TEAMS) sides[team].name(names[team]);
    },
    start({ seconds }) {
      clock.reset(seconds);
      setAhead(null);
      for (const team of TEAMS) sides[team].reset();
    },
    update(status) {
      clock.update(status);
      const { blue, red } = status.scores;
      if (blue) sides.blue.update(blue);
      if (red) sides.red.update(red);
      const lead = (blue?.total ?? 0) - (red?.total ?? 0);
      setAhead(lead === 0 ? null : lead > 0 ? 'blue' : 'red');
    },
  };
}

function createSide(team: Team) {
  const score = createScore('', team);
  const trees = createTreeRow();
  const penalties = el('span', { class: 'team-penalties' });
  const setPenalties = onChange((points: number) => {
    penalties.textContent = points < 0 ? `${formatPoints(points)} penalties` : 'No penalties';
    penalties.classList.toggle('is-loss', points < 0);
  });
  const element = el(
    'div',
    { class: `team team-${team}`, role: 'group' },
    el('div', { class: 'team-work' }, trees.element, penalties),
    score.element,
  );
  /** A stack cannot change without changing the points, so the trees are looked for only then. */
  let earned = 0;
  return {
    element,
    name(name: string) {
      score.name(name);
      element.setAttribute('aria-label', name);
    },
    reset() {
      earned = 0;
      score.reset();
      trees.show(NO_TREES);
      setPenalties(0);
    },
    update(now: TeamScore) {
      score.set(now.total);
      setPenalties(penaltiesOf(now));
      if (now.earned === earned) return;
      earned = now.earned;
      trees.show(treesOf(now));
    },
  };
}
