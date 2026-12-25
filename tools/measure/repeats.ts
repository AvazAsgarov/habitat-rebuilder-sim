import { getMode } from '../../src/modes';
import { drillOptions } from '../../src/modes/testing/play-drill';
import type { DrillJob } from './jobs';

/**
 * The exact driver makes no mistakes of its own, so the same start gives the same run again. Of such
 * runs only one is left, or a number would look better proved than it is.
 */
export function withoutRepeats(jobs: readonly DrillJob[]): DrillJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    if (job.player !== 'expert') return true;
    const options = drillOptions({ ...job, modeId: job.drill });
    const start = JSON.stringify(getMode(job.drill).createSetup(options));
    if (seen.has(start)) return false;
    seen.add(start);
    return true;
  });
}
