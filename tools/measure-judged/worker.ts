/** A child process: plays one match after the other until its parent has no more. */
import { judgedOptions, type Violation } from '../../src/modes/judging';
import { playJudged } from '../../src/modes/testing/play-judged';

export interface JudgedJob {
  readonly number: number;
  readonly seed: number;
}

export interface JudgedAnswer {
  readonly job: JudgedJob;
  readonly log: readonly Violation[];
}

async function answer(job: JudgedJob): Promise<JudgedAnswer> {
  const { log } = await playJudged({ ...judgedOptions(job.number), seed: job.seed });
  return { job, log };
}

export function main(): void {
  process.on('message', (job: JudgedJob) => {
    void answer(job).then((result) => process.send!(result));
  });
  process.on('disconnect', () => process.exit());
  process.send!('ready');
}
