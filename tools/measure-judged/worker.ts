import { judgedOptions, type Violation } from '../../src/modes/judging';
import { playJudged } from '../../src/modes/testing/play-judged';
import { serve } from '../measure/serve';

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

export const main = (): void => serve(answer);
