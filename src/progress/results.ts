import { BOT_SKILLS } from '../control/bot';
import type { Pace } from '../control/types';
import type { TeamScore } from '../rules/types';
import { MATCH_SECONDS } from '../spec/rules';
import { LEVELS, PACES, TREE_VALUES, isOneOf } from './choices';
import { isRecord, onOtherTab, read, remove, write } from './storage';
import type { SavedOpponent, SavedResult } from './types';

const NAME = 'results';
const KEEP = 200;

/** What is needed of a match to remember it. A MatchResult has all of it. */
export interface FinishedMatch extends Pick<
  SavedResult,
  'modeId' | 'robotId' | 'level' | 'pace' | 'treeValue' | 'seconds'
> {
  readonly score: Pick<TeamScore, 'total' | 'earned' | 'endPenalties' | 'playPenalties' | 'trees'>;
  /** Set when a robot could break. */
  readonly damage?: object;
  readonly opponent?: Pick<SavedOpponent, 'robotId' | 'skill'> & {
    readonly score: Pick<TeamScore, 'total'>;
  };
}

/** Before version 0.3 every robot drove at full speed, and no result said so. */
const withPace = (stored: unknown): unknown =>
  isRecord(stored) ? { pace: 'full' satisfies Pace, ...stored } : stored;

/** All kept results, newest first. */
export function loadResults(): SavedResult[] {
  const stored = read(NAME);
  return Array.isArray(stored) ? stored.map(withPace).filter(isResult) : [];
}

/**
 * Adds a match to the kept results and returns them all, newest first. When the browser cannot keep
 * them, they last as long as the page is open: it hands them in again as `known`, and the next time
 * that saving works, they are saved as well.
 */
export function saveResult(
  match: FinishedMatch,
  now = new Date(),
  known: readonly SavedResult[] = [],
): SavedResult[] {
  const { modeId, robotId, level, pace, treeValue, seconds, score, damage, opponent } = match;
  const result: SavedResult = {
    date: now.toISOString(),
    modeId,
    robotId,
    level,
    pace,
    treeValue,
    seconds,
    total: score.total,
    earned: score.earned,
    penalties: score.endPenalties + score.playPenalties,
    trees: score.trees,
    ...(damage && { breakdowns: true }),
    ...(opponent && { opponent: summaryOf(opponent) }),
  };
  const stored = loadResults();
  const dates = new Set(stored.map(({ date }) => date));
  const unsaved = known.filter(({ date }) => !dates.has(date));
  const old = [...unsaved, ...stored].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const results = makeRoom([result, ...old]);
  write(NAME, results);
  return results;
}

const summaryOf = ({ robotId, skill, score }: Required<FinishedMatch>['opponent']) => ({
  robotId,
  skill,
  total: score.total,
});

/**
 * Lets the oldest go. A record stays, however old it is: it is the score to beat. Every level of
 * help has its own, because the same points are worth more with less help.
 */
function makeRoom(results: readonly SavedResult[]): SavedResult[] {
  const records = new Set(
    LEVELS.flatMap((level) => {
      const same = results.filter((result) => result.level === level);
      return same.map((result) => bestResult(same, result));
    }),
  );
  const others = results.filter((result) => !records.has(result));
  const kept = new Set(others.slice(0, Math.max(0, KEEP - records.size)));
  return results.filter((result) => records.has(result) || kept.has(result));
}

/** False when the browser did not take the result: it is gone when the page closes. */
export const isSaved = ({ date }: SavedResult): boolean =>
  loadResults().some((stored) => stored.date === date);

/** Reports the results again whenever another tab has added or deleted some. */
export const followResults = (changed: (results: SavedResult[]) => void): void =>
  onOtherTab(NAME, () => changed(loadResults()));

export const clearResults = (): void => remove(NAME);

/**
 * A match against a bot that somebody ended before the time was over. The other side could still
 * have scored, so it has no winner and never counts.
 */
export const wasStopped = (match: {
  readonly seconds: number;
  readonly opponent?: object;
}): boolean => match.opponent !== undefined && match.seconds < MATCH_SECONDS;

/** What two matches must have in common before their scores can be compared. */
export type Contest = Pick<SavedResult, 'modeId' | 'robotId' | 'treeValue'>;

/** The highest score with this robot in this mode, at any speed: the result says at which. */
export function bestResult(
  results: readonly SavedResult[],
  { modeId, robotId, treeValue }: Contest,
): SavedResult | null {
  let best: SavedResult | null = null;
  for (const result of results) {
    const same =
      result.modeId === modeId && result.robotId === robotId && result.treeValue === treeValue;
    if (!same || wasStopped(result)) continue;
    if (!best || result.total > best.total) best = result;
  }
  return best;
}

function isResult(value: unknown): value is SavedResult {
  if (!isRecord(value)) return false;
  const { date, modeId, robotId, level, pace, treeValue } = value;
  const { seconds, total, earned, penalties, trees } = value;
  return (
    (value.opponent === undefined || isOpponent(value.opponent)) &&
    (value.breakdowns === undefined || value.breakdowns === true) &&
    [date, modeId, robotId].every((text) => typeof text === 'string') &&
    !Number.isNaN(Date.parse(date as string)) &&
    [seconds, total, earned, penalties, trees].every(Number.isFinite) &&
    isOneOf(LEVELS, level) &&
    isOneOf(PACES, pace) &&
    isOneOf(TREE_VALUES, treeValue)
  );
}

const isOpponent = (value: unknown): value is SavedOpponent =>
  isRecord(value) &&
  typeof value.robotId === 'string' &&
  isOneOf(BOT_SKILLS, value.skill) &&
  Number.isFinite(value.total);
