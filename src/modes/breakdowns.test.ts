/** Whoever drives well never sees a breakdown, in a whole match with every robot. */
import { expect, test } from 'vitest';
import { Autopilot, EXPERT, LEARNER } from '../control/autopilot';
import { getRobot, ROBOTS } from '../robots';
import { MATCH_SECONDS } from '../spec/rules';
import { playDrill } from './testing/play-drill';
import type { SessionOptions } from './types';

const drivers = { expert: EXPERT, learner: LEARNER } as const;
const matches = ROBOTS.flatMap(({ id, name }) =>
  (['expert', 'learner'] as const).map((driver) => ({ id, name, driver })),
);

test.each(matches)(
  '$name survives a match with an automatic $driver',
  async ({ id, driver }) => {
    const options: SessionOptions = {
      modeId: 'solo-match',
      robotId: id,
      level: 'easy',
      treeValue: 140,
      team: 'blue',
      seed: 1,
      breakdowns: true,
    };
    const skill = { ...drivers[driver], seed: options.seed, seconds: MATCH_SECONDS };
    const pilot = new Autopilot(getRobot(id), options.team, skill);
    const { damage, score } = await playDrill(options, pilot);
    expect(score.trees).toBeGreaterThan(1);
    expect(damage).toEqual({ hardHits: 0, worn: [] });
  },
  120_000,
);
