/** The result of two friends: who won, what decided it, and for each what to do better. */
import { isBot, type Outcome } from '../../../modes';
import type { MatchResult, OpponentResult } from '../../../modes/types';
import { wasStopped } from '../../../progress';
import { robotName } from '../../logic/catalogue';
import type { Bill } from '../../logic/bill';
import { headline, whatDecided } from '../../logic/duel';
import { formatPoints } from '../../logic/format';
import { LEVEL_NAMES } from '../../logic/names';
import { swapSides } from '../../logic/people';
import { SIDE_NAMES } from '../../logic/team-words';
import { lossesOf } from '../../logic/two-people';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { decidedBy, finalScores } from './final-scores';
import type { ResultPage } from './page';
import {
  billOf,
  endingTitle,
  hitsNote,
  hitsWarning,
  matchSeconds,
  NO_WINNER,
  savedNote,
} from './parts';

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

  const column = (
    one: MatchResult | OpponentResult,
    level: MatchResult['level'],
    bill: Bill,
  ): HTMLElement =>
    el(
      'section',
      { class: 'friend', 'data-owner': one.team, 'aria-label': SIDE_NAMES[one.team] },
      el('p', { class: 'played-with' }, `${robotName(data, one.robotId)}, ${LEVEL_NAMES[level]}`),
      lossList(bill),
      hitsNote(one),
    );

  return {
    title: [
      endingTitle(result, headline(outcome, { team, isFriends: true })),
      ...bills.map((bill, at) => hitsWarning(bill, scores[at]!.team)),
    ],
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
    ],
    advice: null,
    bill: billTable(
      bills.map((bill, at) => ({ bill, side: scores[at]!.team, team: scores[at]!.team })),
      matchSeconds(data, result),
    ),
    other: { label: 'Swap sides', change: swapSides(about.settings) },
  };
}

function lossList(bill: Bill): HTMLElement {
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
