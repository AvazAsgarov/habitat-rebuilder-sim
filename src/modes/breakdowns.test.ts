/** Whoever drives well never sees a breakdown in a drill. Whole matches are in the files beside this. */
import { expect, test } from 'vitest';
import { LEARNER } from '../control/autopilot';
import { ROBOTS } from '../robots';
import { PILOTS } from './testing/pilots';
import { drillOptions, playDrill } from './testing/play-drill';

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
