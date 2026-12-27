import { getMode } from '../../src/modes';
import { startOf, type DrillJob } from './jobs';

/**
 * The exact driver makes no mistakes of its own, so the same start gives the same run again. Of such
 * runs only one is left, or a number would look better proved than it is.
 */
export function withoutRepeats(jobs: readonly DrillJob[]): DrillJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    if (job.player !== 'expert') return true;
    const options = startOf(job);
    const setup = getMode(options.modeId).createSetup(options);
    const start = JSON.stringify([setup, job.accuracy.overBumper]);
    if (seen.has(start)) return false;
    seen.add(start);
    return true;
  });
}
