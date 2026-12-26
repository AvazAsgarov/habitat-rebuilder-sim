/** Whoever drives well never sees a breakdown. In a file of its own, because it plays for a minute. */
import { expect, test } from 'vitest';
import { LEARNER } from '../control/autopilot';
import { ROBOTS } from '../robots';
import { playCareful } from './testing/careful-match';

test.each(ROBOTS)(
  '$name survives a match with an automatic learner',
  async ({ id }) => {
    const { damage, score } = await playCareful(id, LEARNER);
    expect(score.trees).toBeGreaterThan(1);
    expect(damage).toEqual({ hardHits: 0, worn: [] });
  },
  120_000,
);
