/** How a score came together, as a bill: one line per rule. */
import type { RuleEvent, TeamScore } from '../../rules/types';
import { RULES, type RuleId, type RuleInfo } from '../../spec/rules';
import { formatInstant } from './format';
import { tipFor } from './tips';

export interface BillLine {
  readonly rule: RuleInfo;
  readonly count: number;
  /** Points of one, or null when they differ. */
  readonly each: number | null;
  readonly sum: number;
  /** What helps against it. Empty for points. */
  readonly tip: string;
  /** Match times in seconds, in order. */
  readonly times: readonly number[];
}

export interface Bill {
  readonly earned: readonly BillLine[];
  /** Penalties of the final state. */
  readonly end: readonly BillLine[];
  /** Penalties during play. */
  readonly play: readonly BillLine[];
  readonly total: number;
  /** The line that cost most: the first thing to work on. */
  readonly costliest: BillLine | null;
}

/** Entries worth nothing are left out, such as the tree bonus when a tree counts 90. */
export function makeBill(score: TeamScore, log: readonly RuleEvent[]): Bill {
  const state = score.items.filter((item) => item.points !== 0);
  const earned = toLines(state.filter((item) => item.points > 0));
  const end = toLines(state.filter((item) => item.points < 0));
  const play = toLines(log.filter((event) => event.team === score.team && event.points !== 0));
  const penalties = [...play, ...end];
  return {
    earned,
    end,
    play,
    total: sumOf([...earned, ...penalties]),
    costliest: penalties.reduce<BillLine | null>(
      (worst, line) => (!worst || line.sum < worst.sum ? line : worst),
      null,
    ),
  };
}

/** Everything the team would have to pay if the match ended now. */
export const penaltiesOf = ({ endPenalties, playPenalties }: TeamScore): number =>
  endPenalties + playPenalties;

export const sumOf = (lines: readonly BillLine[]): number =>
  lines.reduce((sum, line) => sum + line.sum, 0);

/** All penalties of a bill together: zero or negative. */
export const lossOf = ({ end, play }: Bill): number => sumOf([...end, ...play]);

export interface BillRow {
  readonly rule: RuleInfo;
  /** One entry for each bill, null where the rule does not appear. */
  readonly lines: readonly (BillLine | null)[];
}

/** The same part of several bills next to each other, one row per rule in the order of the rules. */
export const rowsOf = (parts: readonly (readonly BillLine[])[]): BillRow[] =>
  Object.values(RULES).flatMap((rule) => {
    const lines = parts.map((part) => part.find((line) => line.rule.id === rule.id) ?? null);
    return lines.some((line) => line !== null) ? [{ rule, lines }] : [];
  });

/** "10 times, first at 2:44. " on the clock that the player saw; without one it is the time played. */
export function whenOf({ count, times }: BillLine, matchSeconds: number | null): string {
  const first = formatInstant(times[0]!, matchSeconds);
  return count === 1 ? `Once, ${first}. ` : `${count} times, first ${first}. `;
}

/** One line per rule, in the order of the rule list. */
function toLines(events: readonly RuleEvent[]): BillLine[] {
  return (Object.keys(RULES) as RuleId[]).flatMap((id) => {
    const same = events.filter((event) => event.rule === id);
    const first = same[0];
    if (!first) return [];
    return {
      rule: RULES[id],
      count: same.length,
      each: same.every((event) => event.points === first.points) ? first.points : null,
      sum: same.reduce((sum, event) => sum + event.points, 0),
      tip: tipFor(id, same),
      times: same.map((event) => event.time).sort((a, b) => a - b),
    };
  });
}
