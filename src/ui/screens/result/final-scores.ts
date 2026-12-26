/** Both scores where they hung during the match: blue on the left, red on the right. */
import type { Outcome } from '../../../modes';
import type { TeamScore } from '../../../rules/types';
import { TEAMS, type Team } from '../../../spec/field';
import { treesOf } from '../../logic/trees';
import { countUp } from '../../parts/count-up';
import { el } from '../../parts/dom';
import { createTreeRow } from '../../parts/tree-row';
import { SCORE_ID } from './page';

/** `winner` is null after a draw, and as long as nobody has won. */
export function finalScores(
  scores: readonly TeamScore[],
  nameOf: (team: Team) => string,
  winner: Team | null,
): HTMLElement {
  const plate = (score: TeamScore): HTMLElement => {
    const trees = createTreeRow();
    trees.show(treesOf(score));
    return el(
      'div',
      { class: `final final-${score.team}` },
      el('span', {}, nameOf(score.team)),
      countUp(score.total),
      trees.element,
      winner === score.team ? el('b', { class: 'winner' }, 'Winner') : null,
    );
  };
  return el(
    'div',
    { id: SCORE_ID, class: 'finals' },
    ...TEAMS.map((team) => plate(scores.find((score) => score.team === team)!)),
  );
}

/** What moved the scores apart, or nothing when there is nothing to say. */
export const decidedBy = (
  { winner }: Pick<Outcome, 'winner'>,
  lines: readonly string[],
): HTMLElement | null =>
  lines.length === 0
    ? null
    : el(
        'section',
        { class: 'decided' },
        el('h2', {}, winner ? 'What decided it' : 'What was missing'),
        ...lines.map((line) => el('p', {}, line)),
      );
