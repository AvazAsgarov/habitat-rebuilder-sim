/** Whoever drives well never sees a breakdown, in a whole match and in every drill. */
import { expect, test } from 'vitest';
import { Autopilot, EXPERT, LEARNER } from '../control/autopilot';
import { getRobot, ROBOTS } from '../robots';
import { MATCH_SECONDS } from '../spec/rules';
import { PILOTS } from './testing/pilots';
import { drillOptions, playDrill } from './testing/play-drill';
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

const drills = Object.keys(PILOTS).flatMap((modeId) =>
  ROBOTS.map(({ id, name }) => ({ modeId, id, name })),
);

test.each(drills)(
  '$name survives the drill $modeId at full speed',
  async ({ modeId, id }) => {
    const options = drillOptions({ modeId, robotId: id, seed: 1, pace: 'full', breakdowns: true });
    const { damage } = await playDrill(options, PILOTS[modeId]!(options, LEARNER));
    expect(damage).toEqual({ hardHits: 0, worn: [] });
  },
  120_000,
);
