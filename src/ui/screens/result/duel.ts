/** The result of a match against a bot: who won, what decided it, and both bills side by side. */
import { isBot, type Outcome } from '../../../modes';
import type { MatchResult, OpponentResult } from '../../../modes/types';
import { wasStopped } from '../../../progress';
import { mightDisqualify } from '../../../rules';
import type { TeamScore } from '../../../rules/types';
import { TEAMS, type Team } from '../../../spec/field';
import type { Bill } from '../../logic/bill';
import { endingOf, headline, otherLevel, whatDecided } from '../../logic/duel';
import { formatMoment, formatPoints } from '../../logic/format';
import { opponentName, withHelp } from '../../logic/names';
import { treesOf } from '../../logic/trees';
import { isNewBest } from '../../logic/verdict';
import { countUp } from '../../parts/count-up';
import { el } from '../../parts/dom';
import { SKILL_NAMES } from '../../parts/opponent-choice';
import { createTreeRow } from '../../parts/tree-row';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import {
  adviceSection,
  billOf,
  hitsNote,
  matchSeconds,
  nextStep,
  robotName,
  savedNote,
} from './parts';

const NO_WINNER = {
  title: 'No winner',
  text: 'Only a whole match counts. Play until the clock says 0:00.',
};

export function duelResult(
  data: UiData,
  result: MatchResult,
  outcome: Outcome,
  about: AboutResult,
): ResultPage {
  const opponent = result.opponent!;
  const { team, treeValue } = result;
  const own = billOf(result.score, result.log);
  const bot = billOf(opponent.score, opponent.log);
  const stopped = wasStopped(result);
  const title = stopped ? `Stopped ${formatMoment(result.seconds, null)}` : headline(outcome, team);
  const ending = endingOf(outcome, team);
  const skill =
    stopped || !isBot(opponent)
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
        '.',
      ),
    ].filter((item) => item !== null),
    story: [
      finalScores(result, opponent, stopped ? null : outcome.winner),
      hitsNote(result),
      // Whoever played for a step reads there that the match was too short.
      ...(stopped ? [about.step ? null : adviceSection(NO_WINNER)] : why(result, outcome, about)),
      savedNote(about.saved),
    ].filter((item) => item !== null),
    advice: stopped ? null : nextStep(data, result, own),
    bill: billTable([own, bot], matchSeconds(data, result)),
    ...(skill && {
      other: { label: `Play ${SKILL_NAMES[skill]}`, change: { botSkill: skill } },
    }),
  };
}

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
  const lines = whatDecided(outcome, result, result.opponent!);
  return [
    best && isNewBest(total, best)
      ? el(
          'p',
          { class: 'compare is-best' },
          `New best! The old one was ${formatPoints(best.total)}.`,
        )
      : null,
    lines.length === 0
      ? null
      : el(
          'section',
          { class: 'decided' },
          el('h2', {}, outcome.winner ? 'What decided it' : 'What was missing'),
          ...lines.map((line) => el('p', {}, line)),
        ),
  ];
}

/** Both scores where they hung during the match: blue on the left, red on the right. */
function finalScores(
  result: MatchResult,
  opponent: OpponentResult,
  winner: Team | null,
): HTMLElement {
  const plate = (score: TeamScore): HTMLElement => {
    const trees = createTreeRow();
    trees.show(treesOf(score));
    const name = score.team === result.team ? 'You' : opponentTitle(opponent);
    return el(
      'div',
      { class: `final final-${score.team}` },
      el('span', {}, name),
      countUp(score.total),
      trees.element,
      winner === score.team ? el('b', { class: 'winner' }, 'Winner') : null,
    );
  };
  const scores = [result.score, opponent.score];
  return el(
    'div',
    { id: SCORE_ID, class: 'finals' },
    ...TEAMS.map((team) => plate(scores.find((score) => score.team === team)!)),
  );
}
