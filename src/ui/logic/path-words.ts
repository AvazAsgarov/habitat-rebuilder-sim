/** What the learning path says: what has to be reached, and what to do next. */
import type { Driven } from '../../modes';
import type { ModeDefinition } from '../../modes/types';
import {
  nextStep,
  pathOf,
  type BestRun,
  type Evidence,
  type Skill,
  type Step,
} from '../../progress';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { MATCH_SECONDS } from '../../spec/rules';
import { starGoal } from './drill';
import { drillRecord, starSum } from './drill-record';
import { formatMeasure } from './format';
import { SKILL_NAMES } from './names';

/** What has to be reached, in the unit of the drill or in trees and points. */
export function goalOf(
  { skill: { target } }: Step,
  { drill }: ModeDefinition,
  driven: Driven,
): string {
  switch (target.kind) {
    case 'stars': {
      const text = starGoal(drill!, driven, target.stars);
      const isWhole = text === drill!.firstStar || drill!.situations !== undefined;
      return isWhole ? text : `${drill!.measure.label} ${text}`;
    }
    case 'cross':
      return '1 piece carried across';
    case 'block':
      return '1 block in a container';
    case 'trees':
      return target.trees === 1 ? '1 finished tree' : `${target.trees} finished trees`;
    case 'clean':
      return `${MATCH_SECONDS / 60} minutes, 1 tree, no penalty`;
    case 'win':
      return `More points than ${SKILL_NAMES[target.bot]}`;
    case 'tournament':
      return '5 matches, one table';
  }
}

/** What this robot has reached in a drill, or nothing. */
export function bestOf(
  { id, drill }: ModeDefinition,
  runs: readonly BestRun[],
  robotId: string,
): string {
  const best = drill && drillRecord(runs, id, robotId);
  if (!best) return '';
  if (drill.situations) return starSum(drill.situations, runs, { modeId: id, robotId });
  const { unit } = drill.measure;
  return `Your best: ${formatMeasure(best.value, unit)} ${unit}`;
}

/** Settings that a step needs, for example the bot that has to be beaten. */
export const settingsFor = ({ bot }: Skill): Partial<Settings> => (bot ? { botSkill: bot } : {});

/** The one thing to do next. The change in the settings leads there. */
export interface Offer {
  /** What kind of step it is. */
  readonly about: string;
  readonly title: string;
  readonly change: Partial<Settings> & Pick<Settings, 'modeId'>;
  /** The step of the path, if it is one. */
  readonly stepId?: string;
}

/**
 * The first step that is missing. Whoever has done them all gets the drill where the own record
 * with this robot is missing or has stood longest.
 */
export function offerOf(
  path: readonly Step[],
  modes: readonly ModeDefinition[],
  runs: readonly BestRun[],
  robot: Pick<RobotDefinition, 'id' | 'name'>,
): Offer {
  const step = nextStep(path);
  if (step)
    return {
      about: 'Next step',
      title: step.skill.title,
      change: { ...settingsFor(step.skill), modeId: step.modeId },
      stepId: step.skill.id,
    };
  const records = modes
    .filter(({ drill }) => drill)
    .map((mode) => ({ mode, record: drillRecord(runs, mode.id, robot.id) }))
    .sort((a, b) => ageOf(a.record) - ageOf(b.record));
  const { mode, record } = records[0]!;
  const { measure, situations } = mode.drill!;
  const again = situations
    ? 'Try another situation'
    : record && `Beat your ${formatMeasure(record.value, measure.unit)} ${measure.unit}`;
  return {
    about: mode.title,
    title: (record && again) || `Try it with ${robot.name}`,
    change: { modeId: mode.id },
  };
}

/** Steps of the path that one result has finished. A good match can finish several. */
export interface StepsDone {
  readonly title: string;
  /** What the player can do now. */
  readonly skills: readonly string[];
}

export function stepsDone(before: Evidence, now: Evidence): StepsDone | null {
  const old = pathOf(before);
  const path = pathOf(now);
  const done = path.flatMap(({ isDone }, index) => (isDone && !old[index]!.isDone ? [index] : []));
  if (done.length === 0) return null;
  const numbers = done.map((index) => index + 1);
  const last = numbers.pop();
  return {
    title: path.every(({ isDone }) => isDone)
      ? `All ${path.length} steps done`
      : numbers.length === 0
        ? `Step ${last} of ${path.length} done`
        : `Steps ${numbers.join(', ')} and ${last} of ${path.length} done`,
    skills: done.map((index) => path[index]!.skill.title),
  };
}

const ageOf = (record: BestRun | null): number => (record ? Date.parse(record.date) : 0);
