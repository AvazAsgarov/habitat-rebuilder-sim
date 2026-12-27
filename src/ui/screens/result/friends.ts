/** The result of two friends: who won, what decided it, and for each what to do better. */
import { isBot, type Outcome } from '../../../modes';
import type { MatchResult, OpponentResult } from '../../../modes/types';
import { wasStopped } from '../../../progress';
import { mightDisqualify } from '../../../rules';
import type { Team } from '../../../spec/field';
import { hitsLine } from '../../logic/damage';
import { headline, whatDecided } from '../../logic/duel';
import { formatMoment, formatPoints } from '../../logic/format';
import { LEVEL_NAMES } from '../../logic/names';
import { swapSides } from '../../logic/people';
import { SIDE_NAMES } from '../../logic/team-words';
import { lossesOf } from '../../logic/two-people';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { decidedBy, finalScores } from './final-scores';
import { TITLE_ID, type ResultPage } from './page';
import { billOf, matchSeconds, NO_WINNER, robotName, savedNote } from './parts';

/** More would push the buttons out of the window. The bill has them all. */
const MOST_LOSSES = 2;

export function friendsResult(
  data: UiData,
  result: MatchResult,
  outcome: Outcome,
  about: AboutResult,
): ResultPage {
  const opponent = result.opponent!;
  const { team, treeValue } = result;
  const stopped = wasStopped(result);
  const scores = [result.score, opponent.score] as const;
  const bills = [billOf(result.score, result.log), billOf(opponent.score, opponent.log)] as const;
  const title = stopped
    ? `Stopped ${formatMoment(result.seconds, null)}`
    : headline(outcome, { team, isFriends: true });

  const column = (
    { score, damage, robotId }: MatchResult | OpponentResult,
    level: MatchResult['level'],
    bill: (typeof bills)[number],
  ): HTMLElement =>
    el(
      'section',
      { class: 'friend', 'data-owner': score.team, 'aria-label': SIDE_NAMES[score.team] },
      el('p', { class: 'played-with' }, `${robotName(data, robotId)}, ${LEVEL_NAMES[level]}`),
      lossList(bill),
      damage ? el('p', { class: 'hits' }, hitsLine(damage)) : null,
    );

  return {
    title: [
      el('h1', { id: TITLE_ID, class: stopped ? '' : 'is-ending' }, title),
      ...bills.map((bill, at) => warning(bill, scores[at]!.team)),
    ].filter((item) => item !== null),
    story: [
      finalScores(scores, (one) => SIDE_NAMES[one], stopped ? null : outcome.winner),
      el(
        'div',
        { class: 'friends' },
        column(result, result.level, bills[0]),
        // The friend is no bot, and has a level.
        column(opponent, isBot(opponent) ? result.level : opponent.level, bills[1]),
      ),
      stopped
        ? el('p', { class: 'decided' }, NO_WINNER.text)
        : decidedBy(outcome, whatDecided(outcome, scores, treeValue, true)),
      savedNote(about.saved),
    ].filter((item) => item !== null),
    advice: null,
    bill: billTable(
      bills.map((bill, at) => ({ bill, side: scores[at]!.team, team: scores[at]!.team })),
      matchSeconds(data, result),
    ),
    other: { label: 'Swap sides', change: swapSides(about.settings) },
  };
}

function lossList(bill: Parameters<typeof lossesOf>[0]): HTMLElement {
  const losses = lossesOf(bill);
  if (losses.length === 0) {
    return el('p', { class: 'no-loss' }, icon('tick'), 'No penalty');
  }
  return el(
    'ul',
    { class: 'losses' },
    ...losses
      .slice(0, MOST_LOSSES)
      .map(({ rule, sum }) =>
        el('li', {}, el('strong', {}, formatPoints(sum)), el('span', {}, rule.title)),
      ),
  );
}

/** Said right below the headline: it may matter more than the points. */
function warning({ play }: ReturnType<typeof billOf>, team: Team): HTMLElement | null {
  const hits = play.find(({ rule, count }) => mightDisqualify({ rule: rule.id, count }));
  if (!hits) return null;
  const text = `${SIDE_NAMES[team]}: ${hits.count} hits. A real referee might disqualify the team.`;
  return el('p', { class: 'result-warning' }, text);
}
