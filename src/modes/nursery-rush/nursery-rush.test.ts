/** The whole drill in the real physics, played by the automatic driver against a bot. */
import { describe, expect, test } from 'vitest';
import { LEARNER } from '../../control/autopilot';
import { ROBOTS } from '../../robots';
import { drillOptions, playDrill, type DrillPilot } from '../testing/play-drill';
import type { SessionOptions } from '../types';
import { nurseryRushPilot } from './pilot';

const optionsFor = (robotId: string, more: Partial<SessionOptions> = {}) =>
  drillOptions({ modeId: 'nursery-rush', robotId, seed: 1, ...more });

/** Two of the runs that `npm run measure` plays. */
const RUNS = [
  { team: 'blue', seed: 5 },
  { team: 'red', seed: 2 },
] as const;

const nobody: DrillPilot = {
  next: () => ({ held: new Set(), pressed: new Set() }),
  wantsRescue: false,
};

describe.each(ROBOTS.map(({ id }) => id))('%s', (robotId) => {
  test.each(RUNS)('a learner in $team is faster than a Rookie', async (run) => {
    const options = optionsFor(robotId, run);
    const pilot = nurseryRushPilot(options, LEARNER);
    let before = { task: '', done: 0 };
    const { drill, opponent } = await playDrill(options, pilot, ({ status }) => {
      const { task, done } = status.drill!;
      // Every step that led to the win is one that the display had asked for.
      if (done > before.done && done < 4) expect(before.task).toMatch(/^Take a (block|cone)\.$/);
      before = { task, done };
    });
    expect(drill!.value, drill!.because).not.toBeNull();
    expect(drill!.stars).toBeGreaterThanOrEqual(1);
    expect(drill!.steps).toHaveLength(4);
    expect(drill!.steps!.at(-1)).toBe(drill!.value);
    expect(drill!.track).toBeUndefined();
    expect(opponent).toMatchObject({ robotId, skill: 'rookie' });
  });

  test('a Rookie alone brings its set home, and that ends the drill', async () => {
    const { drill, seconds } = await playDrill(optionsFor(robotId), nobody);
    expect(drill).toEqual({
      value: null,
      stars: 0,
      because: 'The rival was first. You had 0 of 4: the first piece was missing.',
    });
    expect(seconds).toBeLessThan(120);
  });
});
