/** What the learning path says: what has to be reached, and what to do next. */
import type { ModeDefinition } from '../../modes/types';
import { nextStep, type BestRun, type Skill, type Step } from '../../progress';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { MATCH_SECONDS } from '../../spec/rules';
import { drillRecord } from './drill-record';
import { formatMeasure } from './format';
import { SKILL_NAMES } from './names';

/** What has to be reached, in the unit of the drill or in trees and points. */
export function goalOf(
  { skill: { target } }: Step,
  { drill }: ModeDefinition,
  robotId: string,
): string {
  switch (target.kind) {
    case 'stars': {
      const { measure, targets } = drill!;
      const limit = measure.better === 'lower' ? 'less' : 'more';
      return `${measure.label} ${targets(robotId)[target.stars - 1]} ${measure.unit} or ${limit}`;
    }
    case 'block':
      return '1 block in a container';
    case 'trees':
      return target.trees === 1 ? '1 finished tree' : `${target.trees} finished trees`;
    case 'clean':
      return `${MATCH_SECONDS / 60} minutes, 1 tree, no penalty`;
    case 'win':
      return `More points than ${SKILL_NAMES[target.bot]}`;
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
    };
  const records = modes
    .filter(({ drill }) => drill)
    .map((mode) => ({ mode, record: drillRecord(runs, mode.id, robot.id) }))
    .sort((a, b) => ageOf(a.record) - ageOf(b.record));
  const { mode, record } = records[0]!;
  const unit = mode.drill!.measure.unit;
  return {
    about: mode.title,
    title: record
      ? `Beat your ${formatMeasure(record.value, unit)} ${unit}`
      : `Try it with ${robot.name}`,
    change: { modeId: mode.id },
  };
}

const ageOf = (record: BestRun | null): number => (record ? Date.parse(record.date) : 0);
