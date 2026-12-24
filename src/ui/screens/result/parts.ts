/** Pieces of the bill and the advice, shared by both kinds of result. */
import type { MatchResult } from '../../../modes/types';
import type { RuleEvent, TeamScore } from '../../../rules/types';
import { makeBill, type Bill, type BillLine } from '../../logic/bill';
import { formatPoints } from '../../logic/format';
import type { Compared, NextStep } from '../../logic/verdict';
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

const NOT_SAVED =
  'This result is not saved. Your browser does not let this page store it, so it is gone when you close the page.';

export const savedNote = (saved: boolean): HTMLElement | null =>
  saved ? null : el('p', { class: 'not-saved' }, icon('minus'), NOT_SAVED);

/** What a score is compared with: matches in the same mode, with the same robot and tree value. */
export const contestOf = ({ modes, robots }: UiData, result: MatchResult): Compared => ({
  mode: modes.find(({ id }) => id === result.modeId)?.title ?? result.modeId,
  robot: robots.find(({ id }) => id === result.robotId)?.name ?? result.robotId,
  treeValue: result.treeValue,
});

export const pointsCell = (points: number): HTMLElement =>
  el('span', { class: points < 0 ? 'bill-sum is-loss' : 'bill-sum' }, formatPoints(points));

export const countOf = ({ count, each }: BillLine): string =>
  each === null ? `${count}` : `${count} \u00d7 ${formatPoints(each)}`;

export const advice = ({ title, text }: NextStep): HTMLElement =>
  el('section', { class: 'next-step' }, el('h2', {}, title), el('p', {}, text));
