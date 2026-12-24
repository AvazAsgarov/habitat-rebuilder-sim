/** The result of a match against a bot: who won, what decided it, and both bills side by side. */
import type { Outcome } from '../../../modes';
import type { MatchResult, OpponentResult } from '../../../modes/types';
import type { SavedResult } from '../../../progress/types';
import type { TeamScore } from '../../../rules/types';
import { TEAMS } from '../../../spec/field';
import { makeBill, sumOf, type BillLine } from '../../logic/bill';
import { endingOf, headline, nextTry, otherLevel, sideBySide, whatDecided } from '../../logic/duel';
import { formatMoment, formatPoints } from '../../logic/format';
import { hitWarning, reasonOf, type Side } from '../../logic/team-words';
import { treesOf } from '../../logic/trees';
import { el } from '../../parts/dom';
import { SKILL_NAMES } from '../../parts/opponent-choice';
import { LEVEL_NAMES } from '../../parts/settings';
import { createTreeRow } from '../../parts/tree-row';
import type { UiData } from '../../types';
import { advice, countOf, pointsCell } from './parts';
import type { ResultPage } from './index';

export function duelResult(
  { modes, robots }: UiData,
  result: MatchResult,
  outcome: Outcome,
  best: SavedResult | null,
): ResultPage {
  const opponent = result.opponent!;
  const { team, score, treeValue } = result;
  const own = makeBill(score, result.log);
  const bot = makeBill(opponent.score, opponent.log);
  const ending = endingOf(outcome, team);
  const seconds = modes.find(({ id }) => id === result.modeId)?.seconds ?? null;
  const robotName = (id: string): string => robots.find((robot) => robot.id === id)?.name ?? id;
  const skill = otherLevel(opponent.skill, ending, outcome.margin, treeValue);

  return {
    story: [
      el('h1', {}, headline(outcome, team)),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(result.robotId)),
        ` with ${LEVEL_NAMES[result.level]} help against the ${SKILL_NAMES[opponent.skill]} bot with `,
        el('strong', {}, robotName(opponent.robotId)),
        '.',
      ),
      finalScores(result, opponent, outcome),
      ...(best && score.total > best.total
        ? [
            el(
              'p',
              { class: 'compare is-best' },
              `New best score: ${score.total - best.total} more than before.`,
            ),
          ]
        : []),
      el(
        'section',
        { class: 'decided' },
        el('h2', {}, 'What decided it'),
        el('p', {}, whatDecided(outcome, team)),
      ),
      advice(nextTry(own, ending, outcome.margin, treeValue)),
    ],
    bill: [
      el(
        'div',
        { class: 'duel-bill' },
        el('p', { class: 'duel-heads' }, el('span', {}), el('b', {}, 'You'), el('b', {}, 'Bot')),
        part('Points', own.earned, bot.earned, null),
        part('Penalties at the end', own.end, bot.end, () => null),
        part('Penalties during the match', own.play, bot.play, ({ times }) =>
          times.map((time) => formatMoment(time, seconds)).join(', '),
        ),
        el(
          'p',
          { class: 'sum' },
          el('span', {}, 'Total'),
          el('strong', {}, formatPoints(own.total)),
          el('strong', {}, formatPoints(bot.total)),
        ),
      ),
    ],
    ...(skill && {
      other: { label: `Play ${SKILL_NAMES[skill]}`, change: { botSkill: skill } },
    }),
  };
}

/** Both scores where they hung during the match: blue on the left, red on the right. */
function finalScores(result: MatchResult, opponent: OpponentResult, { winner }: Outcome) {
  const plate = (score: TeamScore): HTMLElement => {
    const trees = createTreeRow();
    trees.show(treesOf(score));
    const name = score.team === result.team ? 'You' : `${SKILL_NAMES[opponent.skill]} bot`;
    return el(
      'div',
      { class: `final final-${score.team}` },
      el('span', {}, name),
      el('strong', {}, formatPoints(score.total)),
      trees.element,
      winner === score.team ? el('b', { class: 'winner' }, 'Winner') : null,
    );
  };
  const scores = [result.score, opponent.score];
  return el(
    'div',
    { class: 'finals' },
    ...TEAMS.map((team) => plate(scores.find((score) => score.team === team)!)),
  );
}

/** One part of both bills. `when` belongs to penalties: it says when they happened. */
function part(
  title: string,
  own: readonly BillLine[],
  bot: readonly BillLine[],
  when: ((line: BillLine) => string | null) | null,
): HTMLElement {
  const rows = sideBySide(own, bot);
  return el(
    'section',
    { class: 'bill-part' },
    el('h2', {}, el('span', {}, title), pointsCell(sumOf(own)), pointsCell(sumOf(bot))),
    rows.length === 0 ? el('p', { class: 'none' }, 'None on either side.') : null,
    ...rows.map((row) =>
      el(
        'div',
        { class: 'bill-line' },
        el('strong', {}, (row.own ?? row.bot)!.rule.title),
        cell(row.own),
        cell(row.bot),
        when && row.own ? reason('you', row.own, when(row.own)) : null,
        when && row.bot ? reason('bot', row.bot, when(row.bot)) : null,
      ),
    ),
  );
}

const cell = (line: BillLine | null): HTMLElement =>
  line === null
    ? el('span', { class: 'bill-sum is-none' }, '0')
    : el(
        'span',
        { class: 'bill-cell' },
        el('span', { class: 'bill-count' }, countOf(line)),
        pointsCell(line.sum),
      );

/** Why it cost points. The player also gets a tip; the bot has to find out by itself. */
function reason(side: Side, { rule, count }: BillLine, when: string | null): HTMLElement {
  const words = [
    reasonOf(rule.id, side),
    side === 'you' ? rule.tip : null,
    hitWarning(rule.id, count, side),
  ];
  return el(
    'p',
    {},
    el('b', {}, `${side === 'you' ? 'You' : 'Bot'}${when ? `, ${when}` : ''}. `),
    words.filter((text) => text !== null).join(' '),
  );
}
