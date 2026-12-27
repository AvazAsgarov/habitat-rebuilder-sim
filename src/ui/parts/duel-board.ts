/**
 * The scoreboard for two teams. It hangs where the field does the same: blue on the left, red on the
 * right, and each team's containers in the order in which they stand at the wall.
 */
import type { TeamScore } from '../../rules/types';
import { TEAMS, type Team } from '../../spec/field';
import { penaltiesOf } from '../logic/bill';
import { formatCount, formatPoints } from '../logic/format';
import { leaderOf } from '../logic/leader';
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
      for (const team of TEAMS) {
        const score = status.scores[team];
        if (score) sides[team].update(score);
      }
      setAhead(leaderOf(status.scores));
    },
  };
}

function createSide(team: Team) {
  const score = createScore('', team);
  const trees = createTreeRow();
  // Instead of the small pictures, where the board has no room beside the scores.
  const count = el('span', { class: 'team-count' });
  const setCount = onChange((finished: number) => {
    count.textContent = formatCount(finished, 'tree');
  });
  const penalties = el('span', { class: 'team-penalties' });
  const setPenalties = onChange((points: number) => {
    const word = el('span', { class: 'team-penalties-word' }, ' penalties');
    penalties.replaceChildren(...(points < 0 ? [formatPoints(points), word] : []));
  });
  const element = el(
    'div',
    { class: `team team-${team}`, role: 'group' },
    el('div', { class: 'team-work' }, trees.element, count, penalties),
    score.element,
  );
  return {
    element,
    name(name: string) {
      score.name(name);
      element.setAttribute('aria-label', name);
    },
    reset() {
      score.reset();
      trees.show(NO_TREES);
      setCount(0);
      setPenalties(0);
    },
    update(now: TeamScore) {
      score.set(now.total);
      setPenalties(penaltiesOf(now));
      trees.show(treesOf(now));
      setCount(now.trees);
    },
  };
}
