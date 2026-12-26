/** The result of a match against a bot: who won, what decided it, and both bills side by side. */
import { isBot, type Outcome } from '../../../modes';
import type { MatchResult, OpponentResult } from '../../../modes/types';
import { wasStopped } from '../../../progress';
import { mightDisqualify } from '../../../rules';
import type { Bill } from '../../logic/bill';
import { endingOf, headline, otherLevel, whatDecided } from '../../logic/duel';
import { formatMoment, formatPoints } from '../../logic/format';
import { opponentName, withHelp } from '../../logic/names';
import { isNewBest } from '../../logic/verdict';
import { el } from '../../parts/dom';
import { SKILL_NAMES } from '../../parts/opponent-choice';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { crewSection, swapOffer } from './crew';
import { decidedBy, finalScores } from './final-scores';
import { TITLE_ID, type ResultPage } from './page';
import {
  adviceSection,
  billOf,
  hitsNote,
  matchSeconds,
  nextStep,
  note,
  NO_WINNER,
  robotName,
  savedNote,
} from './parts';

export function duelResult(
  data: UiData,
  result: MatchResult,
  outcome: Outcome,
  about: AboutResult,
): ResultPage {
  const opponent = result.opponent!;
  const { team, treeValue } = result;
  const { tournament } = about;
  const own = billOf(result.score, result.log);
  const bot = billOf(opponent.score, opponent.log);
  const stopped = wasStopped(result);
  const title = stopped
    ? `Stopped ${formatMoment(result.seconds, null)}`
    : headline(outcome, { team, isFriends: false });
  const ending = endingOf(outcome, team);
  const skill =
    stopped || tournament || !isBot(opponent)
      ? null
      : otherLevel(opponent.skill, ending, outcome.margin, treeValue);

  return {
    title: [
      el('h1', { id: TITLE_ID, class: stopped ? '' : 'is-ending' }, title),
      ownWarning(own),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(data, result.robotId)),
        ` ${withHelp(result.level)} against `,
        el('strong', {}, robotName(data, opponent.robotId)),
        tournament ? ` of ${tournament.rival.name}` : '',
        '.',
      ),
    ].filter((item) => item !== null),
    story: [
      finalScores(
        [result.score, opponent.score],
        (one) => (one === team ? 'You' : (tournament?.rival.name ?? opponentTitle(opponent))),
        stopped ? null : outcome.winner,
      ),
      hitsNote(result),
      // Whoever played for a step reads there that the match was too short.
      ...(stopped ? [about.step ? null : adviceSection(NO_WINNER)] : why(result, outcome, about)),
      result.crew ? crewSection(own) : null,
      savedNote(about.saved),
      tournament && !tournament.counts ? note(NOT_COUNTED) : null,
    ].filter((item) => item !== null),
    // In a tournament the page with the table gives it.
    advice: stopped || result.crew || tournament ? null : nextStep(data, result, own),
    bill: billTable([own, bot], matchSeconds(data, result), ['you', 'bot']),
    ...(skill && {
      other: { label: `Play ${SKILL_NAMES[skill]}`, change: { botSkill: skill } },
    }),
    ...(result.crew && !tournament && { other: swapOffer(about.settings) }),
  };
}

const NOT_COUNTED = 'Not in the table: another tab went on with this tournament.';

/** "Rookie bot", or "Friend" */
const opponentTitle = (opponent: OpponentResult): string =>
  isBot(opponent) ? `${opponentName(opponent)} bot` : opponentName({});

/** Said right below the headline: it may matter more than the points. */
function ownWarning({ play }: Bill): HTMLElement | null {
  const hits = play.find(({ rule, count }) => mightDisqualify({ rule: rule.id, count }));
  if (!hits) return null;
  const text = `${hits.count} hits: a real referee might disqualify you.`;
  return el('p', { class: 'result-warning' }, text);
}

/** What a whole match teaches: whether it was a record, and what decided it. */
function why(result: MatchResult, outcome: Outcome, { best }: AboutResult): (HTMLElement | null)[] {
  const { total } = result.score;
  const scores = [result.score, result.opponent!.score] as const;
  const lines = whatDecided(outcome, scores, result.treeValue, false);
  return [
    best && isNewBest(total, best)
      ? el(
          'p',
          { class: 'compare is-best' },
          `New best! The old one was ${formatPoints(best.total)}.`,
        )
      : null,
    decidedBy(outcome, lines),
  ];
}
