/**
 * The best run of every drill, with every robot and at every robot speed. How to use it:
 *
 * - `Logbook` holds the list. It comes from `loadBestRuns()`, grows with `keepBestRun(...)`, and
 *   reaches the menus with `showHome` and the result with `AboutResult.bestRun`.
 * - `bestRun(runs, { modeId, robotId, pace })` is the one to beat, or null.
 * - `drillRecord(runs, modeId, robotId)` is the best one of all speeds, or null.
 * - `isOutdated(run)`: the robots drove differently then. Show it and say from which version it is
 *   (`run.version`). The first run of today that counts takes its place, better or not.
 * - `run.steps`: when each step was done, to say live how far ahead the player is. The clock of the
 *   drill began at `run.steps.at(-1) - run.value`.
 * - `mostStars(runs, modeId)`: the most stars ever earned in a drill, with any robot at any speed.
 *   They stay when an outdated run is replaced, so a learning path never goes back.
 */
import manifest from '../../package.json' with { type: 'json' };
import type { Pace } from '../control/types';
import { EDITION } from '../replay/edition';
import type { Track } from '../replay/track';
import { TEAMS } from '../spec/field';
import { isOneOf, LEVELS, PACES, STARS } from './choices';
import { isRecord, onOtherTab, read, remove, write } from './storage';
import type { Better, SavedDrill, SavedResult, Stars } from './types';

const { version } = manifest;
const NAME = 'best-runs';

/** What two runs must have in common before they can be compared. */
export interface Course {
  readonly modeId: string;
  readonly robotId: string;
  /** The fastest one that the player used. */
  readonly pace: Pace;
  /** Only in drills with situations: each one has its own best run. */
  readonly situation?: string;
}

export interface BestRun extends Course, Pick<SavedResult, 'date' | 'level'> {
  /** In the unit of the drill, see `DrillDefinition.measure`. */
  readonly value: number;
  readonly better: Better;
  /** What this value earned. */
  readonly stars: Stars;
  /** The most that was ever earned on this course, also with an older version. */
  readonly mostStars: Stars;
  /** Version of the simulator that measured it, for the player to read. */
  readonly version: string;
  /** Only runs of the same edition are compared, see EDITION. */
  readonly edition: number;
  /** Match time in seconds when step 1, 2, 3 and so on was done. Only for drills that take the time. */
  readonly steps?: readonly number[];
  /** The way of the robot, only for drills with a ghost. Missing when the browser had no room. */
  readonly track?: Track;
}

/** What is needed of a drill to remember it. A MatchResult has all of it. */
export interface FinishedDrill extends Course, Pick<SavedResult, 'level'> {
  readonly drill?: SavedDrill & Pick<BestRun, 'steps' | 'track'>;
}

/** All best runs, the newest first. */
export function loadBestRuns(): BestRun[] {
  const stored = read(NAME);
  return Array.isArray(stored) ? onePerCourse(stored.map(repaired).filter(isBestRun)) : [];
}

/** The run to beat, or null. */
export const bestRun = (runs: readonly BestRun[], course: Course): BestRun | null =>
  runs.find((run) => nameOf(run) === nameOf(course)) ?? null;

const nameOf = ({ modeId, robotId, pace, situation }: Course): string =>
  JSON.stringify([modeId, robotId, pace, situation]);

/**
 * The best run with this robot, at any speed: the run says at which. One of an older version counts only
 * until there is one of this version.
 */
export function drillRecord(
  runs: readonly BestRun[],
  modeId: string,
  robotId: string,
): BestRun | null {
  const own = runs.filter((run) => run.modeId === modeId && run.robotId === robotId);
  const present = own.filter((run) => !isOutdated(run));
  return (present.length > 0 ? present : own).reduce<BestRun | null>(
    (best, run) => (best && !isBetter(run, best) ? best : run),
    null,
  );
}

export const isOutdated = (run: Pick<BestRun, 'edition'>): boolean => run.edition !== EDITION;

export const mostStars = (runs: readonly BestRun[], modeId: string): Stars =>
  runs.reduce<Stars>(
    (most, run) => (run.modeId === modeId && run.mostStars > most ? run.mostStars : most),
    0,
  );

/**
 * Remembers a run if it counts and is the best one so far, and returns all best runs. When the
 * browser cannot keep them, they last as long as the page is open: it hands them in again as `known`.
 */
export function keepBestRun(
  { modeId, robotId, pace, level, drill }: FinishedDrill,
  better: Better,
  now = new Date(),
  known: readonly BestRun[] = [],
): BestRun[] {
  const runs = [...known, ...loadBestRuns()];
  // Nothing at all, such as no room to the wall, is no record.
  if (drill && drill.value !== null && (better === 'lower' || drill.value > 0)) {
    const { value, stars, steps, track, situation } = drill;
    runs.push({
      modeId,
      robotId,
      pace,
      level,
      value,
      better,
      stars,
      mostStars: stars,
      date: now.toISOString(),
      version,
      edition: EDITION,
      ...(situation && { situation }),
      ...(steps && { steps }),
      ...(track && { track }),
    });
  }
  const best = onePerCourse(runs);
  store(best);
  return best;
}

export const clearBestRuns = (): void => remove(NAME);

/** Reports the best runs again whenever another tab has changed or deleted some. */
export const followBestRuns = (changed: (runs: BestRun[]) => void): void =>
  onOtherTab(NAME, () => changed(loadBestRuns()));

/** A number is short and a track is long: with little room the oldest tracks go first. */
function store(runs: readonly BestRun[]): void {
  for (let tracks = runs.length; tracks >= 0; tracks--) {
    if (write(NAME, [...runs.slice(0, tracks), ...runs.slice(tracks).map(withoutTrack)])) return;
  }
}

const withoutTrack = ({ track: _, ...run }: BestRun): BestRun => run;

function onePerCourse(runs: readonly BestRun[]): BestRun[] {
  const best = new Map<string, BestRun>();
  for (const run of runs) {
    const course = nameOf(run);
    const other = best.get(course);
    const winner = other && !beats(run, other) ? other : run;
    const stars = Math.max(run.mostStars, other?.mostStars ?? 0) as Stars;
    best.set(course, { ...winner, mostStars: stars });
  }
  return [...best.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

function beats(run: BestRun, other: BestRun): boolean {
  if (isOutdated(run) !== isOutdated(other)) return isOutdated(other);
  if (run.edition !== other.edition) return Date.parse(run.date) > Date.parse(other.date);
  return isBetter(run, other);
}

const isBetter = (run: BestRun, other: BestRun): boolean =>
  run.better === 'higher' ? run.value > other.value : run.value < other.value;

/** Older than every edition: such a run is shown as outdated. */
const BEFORE_EDITIONS = 0;

/**
 * Broken steps or a broken track cost the comparison or the ghost, not the record. Runs from before
 * there were editions do not name one.
 */
function repaired(stored: unknown): unknown {
  if (!isRecord(stored)) return stored;
  const { steps, track, edition = BEFORE_EDITIONS, ...others } = stored;
  const run = { ...others, edition };
  return {
    ...run,
    ...(Array.isArray(steps) && steps.length > 0 && steps.every(Number.isFinite) && { steps }),
    ...(isTrackOf(run, track) && { track }),
  };
}

const isTrackOf = (run: Record<string, unknown>, track: unknown): boolean =>
  isRecord(track) &&
  track.robotId === run.robotId &&
  (track.team === undefined || isOneOf(TEAMS, track.team)) &&
  track.edition === run.edition &&
  Number.isFinite(track.seconds) &&
  typeof track.samples === 'string';

const isBestRun = (value: unknown): value is BestRun =>
  isRecord(value) &&
  [value.modeId, value.robotId, value.date, value.version].every(
    (text) => typeof text === 'string',
  ) &&
  !Number.isNaN(Date.parse(value.date as string)) &&
  Number.isInteger(value.edition) &&
  isOneOf(PACES, value.pace) &&
  (value.situation === undefined || typeof value.situation === 'string') &&
  isOneOf(LEVELS, value.level) &&
  isOneOf<Better>(['higher', 'lower'], value.better) &&
  Number.isFinite(value.value) &&
  isOneOf(STARS, value.stars) &&
  isOneOf(STARS, value.mostStars);
