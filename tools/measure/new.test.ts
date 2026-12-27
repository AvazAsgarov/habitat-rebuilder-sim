/**
 * The way of a new drill or a new robot: at first there are no numbers of it, and only runs can bring
 * them. Here nothing at all has been measured yet.
 */
import { expect, test, vi } from 'vitest';
import { EXPERT } from '../../src/control/autopilot';
import { MODES, starsFor } from '../../src/modes';
import { PACES } from '../../src/progress';
import { ROBOTS } from '../../src/robots';
import type { DrillJob } from './jobs';
import { answer } from './worker';

vi.mock('../../src/modes/measured-drills.json', () => ({ default: {} }));

const JOB: DrillJob = {
  type: 'drill',
  drill: 'ramp-run',
  pace: 'full',
  team: 'blue',
  robotId: ROBOTS[0]!.id,
  player: 'expert',
  accuracy: EXPERT,
  seed: 1,
};

test('a drill without numbers can be played to its end, so that it gets some', async () => {
  const run = await answer(JOB);
  expect(run).toMatchObject({ job: JOB, value: expect.any(Number) });
});

const drills = MODES.filter(({ drill }) => drill && !drill.situations && !drill.firstStar);

test.each(drills)('$title gives no star to anybody before it is measured', ({ drill }) => {
  for (const { id: robotId } of ROBOTS) {
    for (const pace of PACES) {
      for (const value of [0, 1, 1000]) expect(starsFor(drill!, { robotId, pace }, value)).toBe(0);
    }
  }
});
