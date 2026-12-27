import type { BuildingPlan } from '../../src/control/bot';
import { runPlan, type LabChoice, type PlanRun } from '../../src/modes/lab';
import { serve } from '../measure/serve';

export interface LabJob {
  readonly choice: LabChoice;
  readonly plan: BuildingPlan;
  readonly seed: number;
}

export interface LabAnswer extends LabJob {
  readonly run: PlanRun;
}

const answer = async (job: LabJob): Promise<LabAnswer> => ({
  ...job,
  run: await runPlan(job.choice, job.plan, job.seed),
});

export const main = (): void => serve(answer);
