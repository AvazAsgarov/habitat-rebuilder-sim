/** What both kinds of result share. */
import type { MatchResult } from '../../../modes/types';
import type { RobotMeasurement } from '../../../robots/measured';
import type { RuleEvent, TeamScore } from '../../../rules/types';
import { adviceFor, type Advice } from '../../logic/advice';
import { makeBill, type Bill } from '../../logic/bill';
import type { Compared } from '../../logic/verdict';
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

const NOT_SAVED = 'Not saved: your browser does not let this page keep results.';

export const savedNote = (saved: boolean): HTMLElement | null =>
  saved ? null : el('p', { class: 'not-saved' }, icon('minus'), NOT_SAVED);

export const matchSeconds = ({ modes }: UiData, { modeId }: MatchResult): number | null =>
  modes.find(({ id }) => id === modeId)?.seconds ?? null;

export const robotName = ({ robots }: UiData, robotId: string): string =>
  robots.find(({ id }) => id === robotId)?.name ?? robotId;

/** What a score is compared with: matches in the same mode, with the same robot, speed and tree value. */
export const contestOf = (data: UiData, result: MatchResult): Compared => ({
  mode: data.modes.find(({ id }) => id === result.modeId)?.title ?? result.modeId,
  robot: robotName(data, result.robotId),
  pace: result.pace,
  treeValue: result.treeValue,
});

/** The measured drivers played whole matches, so only a whole match is compared with them. */
function measuredFor(data: UiData, result: MatchResult): RobotMeasurement | null {
  const seconds = matchSeconds(data, result);
  if (seconds === null || result.seconds < seconds) return null;
  return data.measured.find(({ robotId }) => robotId === result.robotId) ?? null;
}

export const nextStep = (data: UiData, result: MatchResult, bill: Bill): HTMLElement =>
  adviceSection(
    adviceFor({
      bill,
      trees: result.score.trees,
      treeValue: result.treeValue,
      measured: measuredFor(data, result),
    }),
  );

export const adviceSection = ({ title, text }: Advice): HTMLElement =>
  el('section', { class: 'next-step' }, el('h2', {}, title), el('p', {}, text));
