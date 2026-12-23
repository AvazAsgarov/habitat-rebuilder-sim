import type { TeamScore } from '../rules/types';
import type { TreeValue } from '../spec/rules';
import { LEVELS, TREE_VALUES, isOneOf } from './choices';
import { isRecord, read, remove, write } from './storage';
import type { SavedResult } from './types';

const NAME = 'results';
const KEEP = 200;

/** What is needed of a match to remember it. A MatchResult has all of it. */
export interface FinishedMatch extends Pick<
  SavedResult,
  'modeId' | 'robotId' | 'level' | 'treeValue' | 'seconds'
> {
  readonly score: Pick<TeamScore, 'total' | 'earned' | 'endPenalties' | 'playPenalties' | 'trees'>;
}

/** All kept results, newest first. */
export function loadResults(): SavedResult[] {
  const stored = read(NAME);
  return Array.isArray(stored) ? stored.filter(isResult) : [];
}

/** Adds a match to the kept results and returns them all, newest first. */
export function saveResult(match: FinishedMatch, now = new Date()): SavedResult[] {
  const { modeId, robotId, level, treeValue, seconds, score } = match;
  const result: SavedResult = {
    date: now.toISOString(),
    modeId,
    robotId,
    level,
    treeValue,
    seconds,
    total: score.total,
    earned: score.earned,
    penalties: score.endPenalties + score.playPenalties,
    trees: score.trees,
  };
  const results = [result, ...loadResults()].slice(0, KEEP);
  write(NAME, results);
  return results;
}

export const clearResults = (): void => remove(NAME);

/** The highest score in a mode. Matches with another tree value cannot be compared. */
export function bestResult(
  results: readonly SavedResult[],
  modeId: string,
  treeValue: TreeValue,
): SavedResult | null {
  let best: SavedResult | null = null;
  for (const result of results) {
    if (result.modeId !== modeId || result.treeValue !== treeValue) continue;
    if (!best || result.total > best.total) best = result;
  }
  return best;
}

function isResult(value: unknown): value is SavedResult {
  if (!isRecord(value)) return false;
  const { date, modeId, robotId, level, treeValue, seconds, total, earned, penalties, trees } =
    value;
  return (
    [date, modeId, robotId].every((text) => typeof text === 'string') &&
    !Number.isNaN(Date.parse(date as string)) &&
    [seconds, total, earned, penalties, trees].every(Number.isFinite) &&
    isOneOf(LEVELS, level) &&
    isOneOf(TREE_VALUES, treeValue)
  );
}
