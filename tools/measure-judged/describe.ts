/** One match to judge in one line: how much there is to call, how often, and what. */
import type { Violation } from '../../src/modes/judging';
import { MATCH_SECONDS } from '../../src/spec/rules';

const isDuring = ({ time }: Violation): boolean => time < MATCH_SECONDS;
const short = ({ rule, team, time, until, isOpen }: Violation): string =>
  `${time.toFixed(0)}${until - time > 1 ? `-${until.toFixed(0)}` : ''}${team[0]!}${rule.slice(2)}${isOpen ? '?' : ''}`;

/** The longest time in which there is nothing to call. */
export function longestGap(log: readonly Violation[]): number {
  const times = log.filter((one) => !one.isOpen && isDuring(one)).map(({ time }) => time);
  const all = [0, ...times, MATCH_SECONDS].sort((a, b) => a - b);
  return Math.max(...all.slice(1).map((time, i) => time - all[i]!));
}

export function describe(log: readonly Violation[]): string {
  const sure = log.filter(({ isOpen }) => !isOpen);
  const rules = [...new Set(sure.map(({ rule }) => rule.slice(2)))].sort();
  return [
    `${sure.filter(isDuring).length}+${sure.length - sure.filter(isDuring).length} to call`,
    `${log.length - sure.length} open`,
    `gap ${longestGap(log).toFixed(0)} s`,
    rules.join(' '),
    log.map(short).join(' '),
  ].join(' | ');
}
