/** One match to judge in one line: how much there is to call, how often, and what. */
import { isDecided, type Violation } from '../../src/modes/judging';
import type { JudgedMatch } from '../../src/modes/judging/matches';
import { TEAMS } from '../../src/spec/field';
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

/** Above this, more to call is no longer more fun. */
const ENOUGH = 18;

/**
 * How good a match is to judge: much to call, by both robots and of many kinds, with short breaks and
 * little to argue about. Ten seconds of a break weigh as much as two calls.
 */
export function worthOf(log: readonly Violation[]): number {
  const sure = log.filter(({ isOpen }) => !isOpen);
  const kinds = new Set(sure.map(({ rule }) => rule)).size;
  const fewer = Math.min(...TEAMS.map((team) => sure.filter((one) => one.team === team).length));
  const calls = Math.min(sure.length, ENOUGH) + Math.min(fewer, 5);
  return calls + kinds - longestGap(log) / 5 - (log.length - sure.length) * 0.7;
}

/** A robot holds a piece at the end where it was told to, and nowhere else. */
export const isHeldAsTold = (log: readonly Violation[], match: JudgedMatch): boolean =>
  TEAMS.every((team) => {
    const isHeld = log.some((one) => one.rule === 'P-HELD' && one.team === team && isDecided(one));
    return isHeld === match[team].careless.includes('P-HELD');
  });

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
