/** What both kinds of result share. */
import type { MatchResult } from '../../../modes/types';
import { pathOf } from '../../../progress';
import type { RobotMeasurement } from '../../../robots/measured';
import type { RuleEvent, TeamScore } from '../../../rules/types';
import { adviceFor, type Advice, type OwnMatch } from '../../logic/advice';
import { makeBill, type Bill } from '../../logic/bill';
import { hitsLine } from '../../logic/damage';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { AboutResult, UiData } from '../../types';
import type { ResultPage } from './page';

/** The bill of one team. It has to add up to what the referee says. */
export function billOf(score: TeamScore, log: readonly RuleEvent[]): Bill {
  const bill = makeBill(score, log);
  if (bill.total !== score.total) {
    console.error(`The bill gives ${bill.total}, the referee says ${score.total}`);
  }
  return bill;
}

export const NO_WINNER: Advice = {
  title: 'No winner',
  text: 'Only a whole match counts. Play until the clock says 0:00.',
};

const NOT_SAVED = 'Not saved: your browser does not let this page keep results.';

export const note = (text: string): HTMLElement =>
  el('p', { class: 'not-saved' }, icon('minus'), text);

export const savedNote = (saved: boolean): HTMLElement | null => (saved ? null : note(NOT_SAVED));

/** Only in a match with breakdowns: how the robot was treated. */
export const hitsNote = ({ damage }: MatchResult): HTMLElement | null =>
  damage ? el('p', { class: 'hits' }, hitsLine(damage)) : null;

export const modeTitle = ({ modes }: UiData, { modeId }: MatchResult): string =>
  modes.find(({ id }) => id === modeId)?.title ?? modeId;

export const matchSeconds = ({ modes }: UiData, { modeId }: MatchResult): number | null =>
  modes.find(({ id }) => id === modeId)?.seconds ?? null;

export const robotName = ({ robots }: UiData, robotId: string): string =>
  robots.find(({ id }) => id === robotId)?.name ?? robotId;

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
    ...{ trees: score.trees, treeValue, team, pace, level },
    ...{ hasPlaced: isDone('first-block'), hasBuilt: isDone('first-tree') },
    capacity: data.robots.find(({ id }) => id === robotId)?.capacity ?? 1,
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
