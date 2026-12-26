/** A child process: does one job after the other until its parent has no more. */
import { getRobot } from '../../src/robots';
import { getCourse } from '../../src/modes/testing/courses';
import { playDrill } from '../../src/modes/testing/play-drill';
import { startOf, type Answer, type Job } from './jobs';
import { playMatch } from './match';
import { allowedMiss } from './miss';

async function answer(job: Job): Promise<Answer> {
  if (job.type === 'match') {
    return { job, match: await playMatch(job) };
  }
  if (job.type === 'drill') {
    const course = getCourse(job.drill);
    const options = startOf(job);
    const { drill } = await playDrill(options, course.pilot(options, job.skill, job.seed));
    const { value, because } = drill!;
    const written = value === null ? null : (course.record?.(value, options) ?? value);
    return { job, value: written, because };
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
