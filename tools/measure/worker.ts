/** A child process: does one job after the other until its parent has no more. */
import { getRobot } from '../../src/robots';
import { PILOTS } from '../../src/modes/testing/pilots';
import { drillOptions, playDrill } from '../../src/modes/testing/play-drill';
import type { Answer, Job } from './jobs';
import { playMatch } from './match';
import { allowedMiss } from './miss';

async function answer(job: Job): Promise<Answer> {
  if (job.type === 'match') {
    return { job, match: await playMatch(job) };
  }
  if (job.type === 'drill') {
    const { drill: modeId, robotId, team, seed, pace } = job;
    const options = drillOptions({ modeId, robotId, team, seed, pace });
    const { drill } = await playDrill(options, PILOTS[modeId]!(options, job.skill));
    return { job, value: drill!.value, because: drill!.because };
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
