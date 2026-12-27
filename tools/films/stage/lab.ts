/** The matches that the strategy lab compares in the films. They need no picture. */
import type { BuildingPlan } from '../../../src/control/bot';
import { runPlan, type LabChoice, type PlanRun } from '../../../src/modes/lab';

/** The robot of the trailer, alone on the field. */
export const LAB_CHOICE: LabChoice = { robotId: 'roller-tube', pace: 'full', treeValue: 140 };

export const playLab = (plan: BuildingPlan, seed: number): Promise<PlanRun> =>
  runPlan(LAB_CHOICE, plan, seed);
