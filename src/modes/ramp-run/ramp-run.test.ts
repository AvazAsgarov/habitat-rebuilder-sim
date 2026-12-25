/** The whole drill in the real physics, played by the automatic driver. */
import { describe, expect, test } from 'vitest';
import { EXPERT, LEARNER } from '../../control/autopilot';
import { unpackTrack } from '../../replay';
import { ROBOTS } from '../../robots';
import { PACES } from '../../progress';
import { Beginner } from '../testing/beginner';
import { Led } from '../testing/obedient';
import { drillOptions, playDrill, type DrillPilot } from '../testing/play-drill';
import type { SessionOptions } from '../types';
import { courseOf } from './course';
import { rampRunPilot } from './pilot';

const optionsFor = (robotId: string, more: Partial<SessionOptions> = {}) =>
  drillOptions({ modeId: 'ramp-run', robotId, seed: 1, ...more });

/**
 * Drives like the other one, but opens the hand behind the bumper. There the load falls on the floor.
 * On the bumper the nose comes up under it, and a load that lies on the frame is still carried.
 */
function dropping(pilot: DrillPilot, turnZ: number): DrillPilot {
  return {
    next(state) {
      const keys = pilot.next(state);
      const { position, gripClosed } = state.robots[0]!;
      const isBehind = position[2] < turnZ;
      return isBehind && gripClosed ? { held: keys.held, pressed: new Set(['grip']) } : keys;
    },
    wantsRescue: false,
  };
}

describe.each(ROBOTS.map(({ id }) => id))('%s', (robotId) => {
  test('a learner finishes the run and earns a star, and the way is kept', async () => {
    const options = optionsFor(robotId);
    const { drill, score } = await playDrill(options, rampRunPilot(options, LEARNER));
    expect(drill!.stars).toBeGreaterThanOrEqual(1);
    expect(score.playPenalties).toBe(0);
    const run = unpackTrack(drill!.track!)!;
    expect(run.seconds).toBe(drill!.value);
    // The first body is the frame. It crosses the line in the lane at the start and at the end.
    const { start } = courseOf('blue');
    for (const time of [0, run.seconds]) {
      const [x, , z] = run.poseAt(time);
      expect(z).toBeCloseTo(start.from[1], 1);
      expect(x).toBeGreaterThan(start.from[0]);
      expect(x).toBeLessThan(start.to[0]);
    }
  });

  test('whoever only does what the display says earns a star', async () => {
    const options = optionsFor(robotId);
    const pilot = new Led(options);
    const { drill } = await playDrill(options, pilot, ({ status }) => {
      pilot.said = status.drill!.task;
    });
    expect(drill!.stars, drill!.because).toBeGreaterThanOrEqual(1);
  });

  test('without the turn it does not count', async () => {
    const options = optionsFor(robotId);
    const pilot = rampRunPilot(options, EXPERT, { skipTurn: true });
    const { drill } = await playDrill(options, pilot);
    expect(drill).toMatchObject({ value: null, stars: 0 });
    expect(drill!.because).toMatch(/before the turn line/);
    expect(drill!.track).toBeUndefined();
  });

  test('an open hand ends the run at once', async () => {
    const options = optionsFor(robotId);
    const pilot = dropping(rampRunPilot(options, EXPERT), courseOf('blue').turn.from[1]);
    const { drill, seconds } = await playDrill(options, pilot);
    expect(drill).toMatchObject({ value: null, stars: 0 });
    expect(drill!.because).toMatch(/^You lost a (block|cone)\.$/);
    expect(seconds).toBeLessThan(25);
  });
});

const BEGINNERS = ROBOTS.flatMap(({ id }) =>
  PACES.flatMap((pace) =>
    (['left', 'right', 'backwards'] as const).map((wayHome) => [id, pace, wayHome] as const),
  ),
);

test.each(BEGINNERS)(
  'a beginner in the %s at %s speed comes home (%s) and stays far from the border',
  async (robotId, pace, wayHome) => {
    const options = optionsFor(robotId, { pace });
    let nearest = Infinity;
    const pilot = new Beginner(options, wayHome);
    const { drill } = await playDrill(options, pilot, (_, { robots }) => {
      nearest = Math.min(nearest, ...robots[0]!.footprint.map(([x]) => -x));
    });
    expect(drill!.because).not.toMatch(/count/);
    expect(drill!.value).not.toBeNull();
    expect(nearest).toBeGreaterThan(0.5);
    // At full speed a tap turns the robot too far, and coming home backwards is easier.
    if (pace !== 'full' || wayHome === 'backwards') expect(drill!.stars).toBeGreaterThanOrEqual(1);
  },
);

test('it can be run on the red side, too', async () => {
  const options = optionsFor(ROBOTS[0]!.id, { team: 'red' });
  const { drill } = await playDrill(options, rampRunPilot(options, EXPERT));
  expect(drill!.stars).toBeGreaterThanOrEqual(2);
});
