/** What the page says about the number of a drill, during the run and after it. */
import {
  situationStars,
  starsFor,
  targetsOfRun,
  type Driven,
  type DrillStatus,
  type Measure,
  type ModeDefinition,
  type Situations,
  type Stars,
} from '../../modes';
import { isOutdated, type BestRun, type Course } from '../../progress';
import type { Advice } from './advice';
import { formatMeasure } from './format';

type Drill = NonNullable<ModeDefinition['drill']>;

/**
 * The stars this run can still earn. In every drill the number only gets worse while it runs: the
 * time goes on, and the smallest room can only shrink.
 */
export const starsInReach = (drill: Drill, driven: Driven, value: number | null): Stars =>
  value === null ? 3 : starsFor(drill, driven, value);

/** A target as it stands on the board, so that "6.0 s" is as long as "6.1 s". */
function targetText(drill: Drill, driven: Driven, stars: Exclude<Stars, 0>): string | null {
  const target = targetsOfRun(drill, driven)[stars - 1]!;
  const { unit } = drill.measure;
  return Number.isNaN(target) ? null : `${unit === 's' ? target.toFixed(1) : target} ${unit}`;
}

/** Instead of a target, for a drill or a robot that is still being built. */
const NOT_MEASURED = 'not measured yet';

/** The value that keeps the stars which are still in reach, or an empty text when none is left. */
export function limitFor(drill: Drill, driven: Driven, stars: Stars): string {
  if (stars === 0) return '';
  if (stars === 1 && drill.firstStar) return drill.firstStar;
  const target = targetText(drill, driven, stars);
  if (target === null) return NOT_MEASURED;
  return drill.measure.better === 'lower' ? `until ${target}` : `from ${target}`;
}

const STAR_WORDS = { 1: 'One star', 2: 'Two stars', 3: 'Three stars' } as const;

/** "14 of 24 stars": all prepared situations together, with this robot at any speed. */
export function starSum(
  situations: Situations,
  runs: readonly BestRun[],
  course: Pick<Course, 'modeId' | 'robotId'>,
): string {
  const stars = situationStars(situations, runs, course);
  return `${stars.reduce<number>((sum, one) => sum + one, 0)} of ${3 * stars.length} stars`;
}

/** What earns this star: "9.7 s or less". */
export function starGoal(drill: Drill, driven: Driven, star: Exclude<Stars, 0>): string {
  if (drill.situations) return `${STAR_WORDS[star]} in one situation`;
  if (star === 1 && drill.firstStar) return drill.firstStar;
  const target = targetText(drill, driven, star);
  if (target === null) return NOT_MEASURED;
  return `${target} or ${drill.measure.better === 'lower' ? 'less' : 'more'}`;
}

/**
 * What to try next. Stars that an earlier run has earned count as well: nobody is sent after a star
 * that he has. `toBeat` is the best value from now on.
 */
export function nextStar(
  drill: Drill,
  driven: Driven,
  { stars, mostStars, toBeat }: { stars: Stars; mostStars: Stars; toBeat: number },
): Advice {
  const { unit } = drill.measure;
  const have = Math.max(stars, mostStars) as Stars;
  if (have < 3) {
    const next = (have + 1) as Exclude<Stars, 0>;
    return { title: 'Next star', text: starGoal(drill, driven, next) };
  }
  return stars === 3
    ? { title: 'All three stars', text: `Now beat ${formatMeasure(toBeat, unit)} ${unit}.` }
    : { title: 'Three stars again', text: starGoal(drill, driven, 3) };
}

/** A tenth of a second is all that somebody can read while driving. The worse side, as at the end. */
export const formatRunning = (value: number, unit: Measure['unit']): string =>
  unit === 's' ? (Math.ceil(value * 10 - 1e-6) / 10).toFixed(1) : formatMeasure(value, unit);

export type GapSide = 'ahead' | 'even' | 'behind';

/** `gap`: seconds behind the best run, negative for ahead. */
export function describeGap(gap: number): { readonly side: GapSide; readonly text: string } {
  const tenths = Math.round(Math.abs(gap) * 10);
  if (tenths === 0) return { side: 'even', text: 'Even with your best' };
  const side = gap < 0 ? 'ahead' : 'behind';
  return { side, text: `${(tenths / 10).toFixed(1)} s ${side}` };
}

/** The run in two facts, for a glance in the pause menu. */
export function runFacts(
  status: Pick<DrillStatus, 'value' | 'done' | 'of'> | undefined,
  { label, unit }: Measure,
): [name: string, value: string][] {
  if (!status) return [];
  const { value, done, of } = status;
  const number: [string, string] = [
    label,
    value === null ? '\u2013' : `${formatRunning(value, unit)} ${unit}`,
  ];
  // A drill about deciding has no steps.
  return of === 0 ? [number] : [['Steps', `${done} of ${of}`], number];
}

type Best = Pick<BestRun, 'value' | 'version' | 'edition'>;

/** "Best 9.82 s". When the robots drove differently then, it is only a memory. */
export function bestText(best: Best, { unit }: Measure): string {
  const value = `${formatMeasure(best.value, unit)} ${unit}`;
  return isOutdated(best) ? `${value} in version ${best.version}` : `Best ${value}`;
}

export interface RunVerdict {
  readonly isBest: boolean;
  readonly text: string;
  /** The best value from now on. */
  readonly toBeat: number;
}

/**
 * The number next to the best one before this run, both as the player reads them. `value` is null
 * for a run that does not count.
 */
export function compareRuns(value: number | null, best: Best, measure: Measure): RunVerdict {
  const { unit, better } = measure;
  const old = `${formatMeasure(best.value, unit)} ${unit}`;
  if (isOutdated(best)) {
    // The first run of today that counts takes its place, better or not.
    const text = `Your best in version ${best.version} was ${old}.`;
    return { isBest: false, text, toBeat: value ?? best.value };
  }
  if (value === null) {
    return { isBest: false, text: `Your best is still ${old}.`, toBeat: best.value };
  }
  const change = Number(formatMeasure(value, unit)) - Number(formatMeasure(best.value, unit));
  if (change === 0) return { isBest: false, text: `The same as your best, ${old}.`, toBeat: value };
  const isBest = change > 0 === (better === 'higher');
  const gap = Math.abs(change);
  const size =
    unit === 's'
      ? `${gap.toFixed(2)} s ${change < 0 ? 'faster' : 'slower'}`
      : `${gap} mm ${change > 0 ? 'more' : 'less'}`;
  return isBest
    ? { isBest, text: `New best! ${size} than ${old}.`, toBeat: value }
    : { isBest, text: `${size} than your best, ${old}.`, toBeat: best.value };
}
