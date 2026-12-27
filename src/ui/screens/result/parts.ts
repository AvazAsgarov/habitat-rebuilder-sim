/** What both kinds of result share. */
import type { MatchResult, OpponentResult } from '../../../modes/types';
import { pathOf, wasStopped } from '../../../progress';
import type { RobotMeasurement } from '../../../robots/measured';
import { mightDisqualify } from '../../../rules';
import type { RuleEvent, TeamScore } from '../../../rules/types';
import { adviceFor, type Advice, type OwnMatch } from '../../logic/advice';
import { makeBill, type Bill } from '../../logic/bill';
import { modeOf, robotName, robotOf } from '../../logic/catalogue';
import { hitsLine } from '../../logic/damage';
import { formatMoment } from '../../logic/format';
import { conditionsOf } from '../../logic/names';
import { SIDE_NAMES, type Whose } from '../../logic/team-words';
import { el, type Child } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { AboutResult, UiData } from '../../types';
import { TITLE_ID, type ResultPage } from './page';

/** The bill of one team. It has to add up to what the referee says. */
export function billOf(score: TeamScore, log: readonly RuleEvent[]): Bill {
  const bill = makeBill(score, log);
  if (bill.total !== score.total) {
    console.error(`The bill gives ${bill.total}, the referee says ${score.total}`);
  }
  return bill;
}

/** Who has won, in these words. A match that was stopped has no winner. */
export function endingTitle(result: MatchResult, words: string): HTMLElement {
  const isStopped = wasStopped(result);
  return el(
    'h1',
    { id: TITLE_ID, class: isStopped ? '' : 'is-ending' },
    isStopped ? `Stopped ${formatMoment(result.seconds, null)}` : words,
  );
}

/** What one person played with, and what comes after that in the same line. */
export const playedWith = (
  data: UiData,
  result: MatchResult,
  ...more: readonly Child[]
): HTMLElement =>
  el(
    'p',
    { class: 'played-with' },
    el('strong', {}, robotName(data, result.robotId)),
    `, ${conditionsOf(result)}`,
    ...more,
  );

/** Said right below the headline: it may matter more than the points. */
export function hitsWarning({ play }: Bill, side: Whose): HTMLElement | null {
  const hits = play.find(({ rule, count }) => mightDisqualify({ rule: rule.id, count }));
  if (!hits) return null;
  const text =
    side === 'you'
      ? `${hits.count} hits: a real referee might disqualify you.`
      : `${SIDE_NAMES[side]}: ${hits.count} hits. A real referee might disqualify the team.`;
  return el('p', { class: 'result-warning' }, text);
}

/** The result next to an earlier one. */
export const comparison = (text: string, look: 'is-best' | 'is-practice' | false): HTMLElement =>
  el('p', { class: look ? `compare ${look}` : 'compare' }, text);

export const NO_WINNER: Advice = {
  title: 'No winner',
  text: 'Only a whole match counts. Play until the clock says 0:00.',
};

const NOT_SAVED = 'Not saved: your browser does not let this page keep results.';

export const note = (text: string): HTMLElement =>
  el('p', { class: 'not-saved' }, icon('minus'), text);

export const savedNote = (saved: boolean): HTMLElement | null => (saved ? null : note(NOT_SAVED));

/** Only in a match with breakdowns: how the robot was treated. */
export const hitsNote = ({ damage }: MatchResult | OpponentResult): HTMLElement | null =>
  damage ? el('p', { class: 'hits' }, hitsLine(damage)) : null;

export const matchSeconds = (data: UiData, { modeId }: MatchResult): number | null =>
  modeOf(data, modeId).seconds;

/** The measured drivers played whole matches, so only a whole match is compared with them. */
function measuredFor(data: UiData, result: MatchResult): RobotMeasurement | null {
  const seconds = matchSeconds(data, result);
  if (seconds === null || result.seconds < seconds) return null;
  return data.measured.find(({ robotId }) => robotId === result.robotId) ?? null;
}

export function nextStep(
  data: UiData,
  result: MatchResult,
  bill: Bill,
  { now }: Pick<AboutResult, 'now'>,
  defeat?: OwnMatch['defeat'],
): Advice {
  const { score, treeValue, team, pace, level, robotId } = result;
  const path = pathOf(now);
  const isDone = (id: string): boolean => path.some((step) => step.skill.id === id && step.isDone);
  return adviceFor({
    bill,
    trees: score.trees,
    treeValue,
    team,
    pace,
    level,
    hasPlaced: isDone('first-block'),
    hasBuilt: isDone('first-tree'),
    capacity: robotOf(data, robotId).capacity,
    measured: measuredFor(data, result),
    ...(defeat && { defeat }),
  });
}

/** The button for an advice that is only another setting. */
export const buttonFor = ({ change }: Advice): ResultPage['other'] =>
  change && { label: change.label, change: change.settings };

export const adviceSection = ({ title, text }: Advice, look = 'next-step'): HTMLElement =>
  el('section', { class: look }, el('h2', {}, title), el('p', {}, text));

/** Beside a finished step, which is the news and needs the room. In a drill the goal is a number. */
export function shortAdvice({ title, text }: Advice, isDrill: boolean): HTMLElement {
  const [when, what] = isDrill ? [title, text] : ['Next time', title];
  return el(
    'section',
    { class: 'next-step is-short' },
    el('p', {}, `${when}: `, el('strong', {}, what)),
  );
}
