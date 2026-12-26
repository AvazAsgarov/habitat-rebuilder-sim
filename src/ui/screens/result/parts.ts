/** What both kinds of result share. */
import type { MatchResult } from '../../../modes/types';
import type { RobotMeasurement } from '../../../robots/measured';
import type { RuleEvent, TeamScore } from '../../../rules/types';
import { adviceFor, type Advice } from '../../logic/advice';
import { makeBill, type Bill } from '../../logic/bill';
import { hitsLine } from '../../logic/damage';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { UiData } from '../../types';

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

export const nextStep = (data: UiData, result: MatchResult, bill: Bill): Advice =>
  adviceFor({
    bill,
    trees: result.score.trees,
    treeValue: result.treeValue,
    measured: measuredFor(data, result),
  });

export const adviceSection = ({ title, text }: Advice, look = 'next-step'): HTMLElement =>
  el('section', { class: look }, el('h2', {}, title), el('p', {}, text));
