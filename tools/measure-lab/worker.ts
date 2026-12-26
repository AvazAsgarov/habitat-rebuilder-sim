/** A child process: plays one match after the other until its parent has no more. */
import type { BuildingPlan } from '../../src/control/bot';
import { runPlan, type LabChoice, type PlanRun } from '../../src/modes/lab';

export interface LabJob {
  readonly choice: LabChoice;
  readonly plan: BuildingPlan;
  readonly seed: number;
}

export interface LabAnswer extends LabJob {
  readonly run: PlanRun;
}

export function main(): void {
  process.on('message', (job: LabJob) => {
    void runPlan(job.choice, job.plan, job.seed).then((run) => process.send!({ ...job, run }));
  });
  process.send!('ready');
}
