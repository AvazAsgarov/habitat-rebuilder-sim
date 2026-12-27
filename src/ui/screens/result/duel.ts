/** The result of a match against a bot: who won, what decided it, and both bills side by side. */
import { BOT_PACES } from '../../../control/bot';
import { isBot, type Outcome } from '../../../modes';
import type { BotOpponent, MatchResult, OpponentResult } from '../../../modes/types';
import { wasStopped } from '../../../progress';
import { robotName } from '../../logic/catalogue';
import { endingOf, headline, otherLevel, whatDecided } from '../../logic/duel';
import { formatPoints } from '../../logic/format';
import { opponentName, SKILL_NAMES, speedName } from '../../logic/names';
import { withName } from '../../logic/team-words';
import { isNewBest } from '../../logic/verdict';
import { whyFewerTrees, type Reason } from '../../logic/work';
import { el } from '../../parts/dom';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { crewSection, swapOffer } from './crew';
import { decidedBy, finalScores } from './final-scores';
import type { ResultPage } from './page';
import {
  adviceSection,
  billOf,
  buttonFor,
  comparison,
  endingTitle,
  hitsNote,
  hitsWarning,
  matchSeconds,
  nextStep,
  note,
  NO_WINNER,
  playedWith,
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
  const name = tournament?.round.rival.name ?? null;
  const own = billOf(result.score, result.log);
  const bot = billOf(opponent.score, opponent.log);
  const stopped = wasStopped(result);
  const ending = endingOf(outcome, team);
  const rival = isBot(opponent) ? opponent : null;
  const skill =
    stopped || !rival ? null : otherLevel(rival.skill, ending, outcome.margin, treeValue);
  const reason = !stopped && ending === 'lost' && rival ? reasonFor(result, rival) : null;
  const defeat = ending === 'lost' ? { margin: outcome.margin, reason } : undefined;
  const advice = stopped || result.crew ? null : nextStep(data, result, own, about, defeat);
  const advised = advice ? buttonFor(advice) : undefined;
  const level = skill
    ? { label: `Play ${SKILL_NAMES[skill]}`, change: { botSkill: skill } }
    : undefined;
  // Whoever has lost needs what the advice says. After a win a better bot is the news.
  const other = ending === 'lost' ? (advised ?? level) : (level ?? advised);

  return {
    title: [
      endingTitle(result, withName(headline(outcome, { team, isFriends: false }), name)),
      hitsWarning(own, 'you'),
      playedWith(
        data,
        result,
        ', against ',
        el('strong', {}, robotName(data, opponent.robotId)),
        name ? ` of ${name}` : '',
        rival ? `, ${speedName(BOT_PACES[rival.skill])}` : '',
      ),
    ],
    story: [
      finalScores(
        [result.score, opponent.score],
        (one) => (one === team ? 'You' : (name ?? opponentTitle(opponent))),
        stopped ? null : outcome.winner,
      ),
      hitsNote(result),
      // Whoever played for a step reads there that the match was too short.
      ...(stopped
        ? [about.step ? null : adviceSection(NO_WINNER)]
        : why(result, outcome, about, reason)),
      result.crew ? crewSection(own) : null,
      savedNote(about.saved),
      tournament && !tournament.counts ? note(NOT_COUNTED) : null,
    ],
    // In a tournament the page with the table gives it.
    advice: tournament ? null : advice,
    bill: billTable(
      [
        { bill: own, side: 'you', team },
        { bill: bot, side: 'bot', team: opponent.team },
      ],
      matchSeconds(data, result),
      name,
    ),
    other: result.crew ? swapOffer(about.settings) : other,
  };
}

const NOT_COUNTED = 'Not in the table: another tab went on with this tournament.';

/** Only a match against a bot knows how both robots worked. */
function reasonFor(
  { work, pace, score }: MatchResult,
  bot: OpponentResult & BotOpponent,
): Reason | null {
  if (!work || !bot.work) return null;
  return whyFewerTrees(
    { work, trees: score.trees, pace },
    { work: bot.work, trees: bot.score.trees, pace: BOT_PACES[bot.skill] },
  );
}

/** "Rookie bot", or "Friend" */
const opponentTitle = (opponent: OpponentResult): string =>
  isBot(opponent) ? `${opponentName(opponent)} bot` : opponentName({});

/** What a whole match teaches: whether it was a record, and what decided it. */
function why(
  result: MatchResult,
  outcome: Outcome,
  { best, tournament }: AboutResult,
  reason: Reason | null,
): (HTMLElement | null)[] {
  const { total } = result.score;
  const scores = [result.score, result.opponent!.score] as const;
  const lines = whatDecided(outcome, scores, result.treeValue, false, reason).map((line) =>
    withName(line, tournament?.round.rival.name ?? null),
  );
  return [
    best && isNewBest(total, best)
      ? comparison(`New best! The old one was ${formatPoints(best.total)}.`, 'is-best')
      : null,
    decidedBy(outcome, lines),
  ];
}
