/** A child process: does one job after the other until its parent has no more. */
import { getRobot } from '../../src/robots';
import type { Answer, Job } from './jobs';
import { playMatch } from './match';
import { allowedMiss } from './miss';

async function answer(job: Job): Promise<Answer> {
  if (job.type === 'match') {
    return { job, match: await playMatch(job.robotId, job.seed, job.skill) };
  }
  return { job, allowed: await allowedMiss(getRobot(job.robotId), job) };
}

export function main(): void {
  process.on('message', (job: Job) => {
    void answer(job).then((result) => process.send!(result));
  });
  process.on('disconnect', () => process.exit());
  process.send!('ready');
}
