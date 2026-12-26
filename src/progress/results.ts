import { BOT_SKILLS } from '../control/bot';
import type { Pace } from '../control/types';
import type { TeamScore } from '../rules/types';
import { MATCH_SECONDS } from '../spec/rules';
import { LEVELS, PACES, STARS, TREE_VALUES, isOneOf } from './choices';
import { isForTwo, type Company } from './company';
import { proofs } from './path';
import { isRecord, onOtherTab, read, remove, write } from './storage';
import type { SavedDrill, SavedOpponent, SavedResult, Stars } from './types';

const NAME = 'results';
/** A drill takes seconds and a match minutes: many short runs must not push the matches out. */
const KEEP = { matches: 200, drills: 100 } as const;

/** What is needed of a match to remember it. A MatchResult has all of it. */
export interface FinishedMatch extends Pick<
  SavedResult,
  'modeId' | 'robotId' | 'level' | 'pace' | 'treeValue' | 'seconds'
> {
  readonly score: Pick<TeamScore, 'total' | 'earned' | 'endPenalties' | 'playPenalties' | 'trees'>;
  readonly rewinds?: number;
  /** Set when a robot could break. */
  readonly damage?: object;
  readonly crew?: true;
  readonly opponent?: Pick<SavedOpponent, 'robotId' | 'skill'> & {
    readonly score: Pick<TeamScore, 'total'>;
  };
  readonly drill?: SavedDrill;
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
  const { modeId, robotId, level, pace, treeValue, seconds, score } = match;
  const { rewinds = 0, damage, crew, opponent, drill } = match;
  const result: SavedResult = {
    date: now.toISOString(),
    modeId,
    robotId,
    level,
    pace,
    treeValue,
    seconds,
    ...(drill ? NO_POINTS : pointsOf(score)),
    ...(rewinds > 0 && { rewinds }),
    ...(damage && { breakdowns: true }),
    ...(crew && { crew }),
    ...(opponent && { opponent: summaryOf(opponent) }),
    ...(drill && { drill: summaryOfDrill(drill) }),
  };
  const stored = loadResults();
  const dates = new Set(stored.map(({ date }) => date));
  const unsaved = known.filter(({ date }) => !dates.has(date));
  const old = [...unsaved, ...stored].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const results = makeRoom([result, ...old]);
  write(NAME, results);
  return results;
}

const summaryOfDrill = ({ value, stars, situation }: SavedDrill): SavedDrill => ({
  value,
  stars,
  ...(situation && { situation }),
});

const NO_POINTS = { total: 0, earned: 0, penalties: 0, trees: 0 } as const;

const pointsOf = ({
  total,
  earned,
  endPenalties,
  playPenalties,
  trees,
}: FinishedMatch['score']) => ({
  total,
  earned,
  penalties: endPenalties + playPenalties,
  trees,
});

const summaryOf = ({ robotId, skill, score }: Required<FinishedMatch>['opponent']) => ({
  robotId,
  ...(skill && { skill }),
  total: score.total,
});

/**
 * Lets the oldest go. The record of a match stays, however old it is: it is the score to beat. Every level of
 * help has its own, because the same points are worth more with less help. A match that proves a
 * skill of the learning path stays as well.
 */
function makeRoom(results: readonly SavedResult[]): SavedResult[] {
  const records = new Set([
    ...LEVELS.flatMap((level) => {
      const same = results.filter((result) => result.level === level);
      return same.map((result) => bestResult(same, result));
    }),
    ...proofs(results),
  ]);
  records.delete(null);
  const matches = results.filter((result) => !result.drill && !records.has(result));
  const drills = results.filter((result) => result.drill);
  const kept = new Set([
    ...records,
    ...matches.slice(0, Math.max(0, KEEP.matches - records.size)),
    ...drills.slice(0, KEEP.drills),
  ]);
  return results.filter((result) => kept.has(result));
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
 * have scored, so it has no winner and never counts. A drill against a rival says itself how it ended.
 */
export const wasStopped = (match: {
  readonly seconds: number;
  readonly opponent?: object;
  readonly drill?: object;
}): boolean => match.opponent !== undefined && !match.drill && match.seconds < MATCH_SECONDS;

/** What two matches must have in common before their scores can be compared. */
export interface Contest extends Pick<SavedResult, 'modeId' | 'robotId' | 'treeValue'>, Company {}

/**
 * The highest score with this robot in this mode, at any speed: the result says at which. A match in
 * which the player went back is practice and never the best, and one that two people played says nothing
 * about one of them. Null for a drill, which has no score. Its best is `bestRun`.
 */
export function bestResult(results: readonly SavedResult[], contest: Contest): SavedResult | null {
  if (isForTwo(contest)) return null;
  const { modeId, robotId, treeValue } = contest;
  let best: SavedResult | null = null;
  for (const result of results) {
    const same =
      result.modeId === modeId && result.robotId === robotId && result.treeValue === treeValue;
    if (!same || result.drill || result.rewinds || isForTwo(result) || wasStopped(result)) continue;
    if (!best || result.total > best.total) best = result;
  }
  return best;
}

function isResult(value: unknown): value is SavedResult {
  if (!isRecord(value)) return false;
  const { date, modeId, robotId, level, pace, treeValue } = value;
  const { seconds, total, earned, penalties, trees, rewinds = 0 } = value;
  return (
    (value.opponent === undefined || isOpponent(value.opponent)) &&
    (value.breakdowns === undefined || value.breakdowns === true) &&
    (value.crew === undefined || value.crew === true) &&
    (value.drill === undefined || isDrill(value.drill)) &&
    [date, modeId, robotId].every((text) => typeof text === 'string') &&
    !Number.isNaN(Date.parse(date as string)) &&
    [seconds, total, earned, penalties, trees, rewinds].every(Number.isFinite) &&
    isOneOf(LEVELS, level) &&
    isOneOf(PACES, pace) &&
    isOneOf(TREE_VALUES, treeValue)
  );
}

const isDrill = (value: unknown): value is SavedDrill =>
  isRecord(value) &&
  (value.value === null || Number.isFinite(value.value)) &&
  (value.situation === undefined || typeof value.situation === 'string') &&
  isOneOf<Stars>(STARS, value.stars);

const isOpponent = (value: unknown): value is SavedOpponent =>
  isRecord(value) &&
  typeof value.robotId === 'string' &&
  (value.skill === undefined || isOneOf(BOT_SKILLS, value.skill)) &&
  Number.isFinite(value.total);
