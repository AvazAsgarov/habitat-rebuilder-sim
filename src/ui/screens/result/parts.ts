/** Pieces of the bill and the advice, shared by both kinds of result. */
import type { RuleEvent, TeamScore } from '../../../rules/types';
import { makeBill, type Bill, type BillLine } from '../../logic/bill';
import { formatPoints } from '../../logic/format';
import type { NextStep } from '../../logic/verdict';
import { el } from '../../parts/dom';

/** The bill of one team. It has to add up to what the referee says. */
export function billOf(score: TeamScore, log: readonly RuleEvent[]): Bill {
  const bill = makeBill(score, log);
  if (bill.total !== score.total) {
    console.error(`The bill gives ${bill.total}, the referee says ${score.total}`);
  }
  return bill;
}

export const pointsCell = (points: number): HTMLElement =>
  el('span', { class: points < 0 ? 'bill-sum is-loss' : 'bill-sum' }, formatPoints(points));

export const countOf = ({ count, each }: BillLine): string =>
  each === null ? `${count}` : `${count} \u00d7 ${formatPoints(each)}`;

export const advice = ({ title, text }: NextStep): HTMLElement =>
  el('section', { class: 'next-step' }, el('h2', {}, title), el('p', {}, text));
