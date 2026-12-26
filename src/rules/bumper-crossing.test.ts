/** P-CROSS where no tape shows the border: on the bumper, where the line of the tapes goes on. */
import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { IDLE } from '../sim';
import { PhysicsWorld } from '../sim/world';
import { BUMPER, PLAN, type Team } from '../spec/field';
import { inches } from '../spec/units';
import { Referee } from './index';
import { play } from './testing/play';
import { DRIVES, ROBOT_HALF, scene, WHEEL_HALF, type RobotOptions } from './testing/scene';

const referee = () => new Referee({ treeValue: 140 });
const crossings = (...parts: Parameters<typeof play>[1][]) =>
  play(referee(), ...parts).filter(({ rule }) => rule === 'P-CROSS');

/** Behind red's tape, straight on over the bumper. */
const BORDER = PLAN.redTape.x1;
const EDGE = PLAN.bumper.y1;
const inch = (metres: number): number => metres / inches(1);
const [FRONT, SIDE] = [inch(ROBOT_HALF[0]), inch(ROBOT_HALF[1])];
const [AXLE, TREAD] = [inch(WHEEL_HALF[0]), inch(WHEEL_HALF[1])];

/** In the other half of the nursery, looking at the bumper. `over` is how far the front reaches over it. */
const nursery = (over: number, options: RobotOptions = DRIVES, team: Team = 'blue') =>
  scene().robot(team, team === 'blue' ? 85 : 56, EDGE + FRONT - over, options);
/** The front wheels are this far on it. */
const wheels = (on: number, options?: RobotOptions, team?: Team) =>
  nursery(FRONT - AXLE + on, options, team);

describe('from the nursery', () => {
  test('a robot may touch the edge and lean over it', () => {
    expect(crossings([2, nursery(0.1)], [2, wheels(-0.05)])).toEqual([]);
  });

  test('a wheel on the other half counts, for either team, and the event says where', () => {
    for (const team of ['blue', 'red'] as const) {
      const events = crossings([1, wheels(-0.05, DRIVES, team)], [1, wheels(0.05, DRIVES, team)]);
      expect(events).toMatchObject([{ team, points: -50, onBumper: true }]);
      expect(events[0]!.time).toBeCloseTo(1, 1);
    }
  });

  test('backwards it is the same', () => {
    const back = { heading: -90, drive: { forward: -1 } };
    expect(crossings([1, wheels(-0.05, back)])).toEqual([]);
    expect(crossings([1, wheels(0.05, back)])).toHaveLength(1);
  });

  test('the own half is free', () => {
    const own = (on: number) =>
      scene().robot('blue', BORDER - SIDE - 0.05, EDGE + AXLE - on, DRIVES);
    expect(crossings([1, own(0.1)], [1, own(5)], [1, own(12)])).toEqual([]);
  });

  test('a wheel that rocks at the edge counts once, a second way onto it counts again', () => {
    const [on, rocks, back] = [wheels(0.1), wheels(-1), wheels(-4.1)];
    expect(crossings([0.2, on], [0.2, rocks], [0.2, on], [0.2, rocks], [0.2, on])).toHaveLength(1);
    expect(crossings([0.2, on], [0.2, back], [0.2, on])).toHaveLength(2);
  });
});

describe('on the bumper', () => {
  const MIDDLE_OF_BUMPER = (PLAN.bumper.y0 + PLAN.bumper.y1) / 2;
  /** Along the bumper, two wheels in front and two behind it. `over`: how far a wheel is past the line. */
  const across = (over: number) =>
    scene().robot('blue', BORDER - TREAD + over, MIDDLE_OF_BUMPER + AXLE, DRIVES);

  test('the frame may hang over the line as long as the wheels do not', () => {
    expect(SIDE).toBeGreaterThan(TREAD);
    expect(crossings([1, across(-0.05)])).toEqual([]);
    expect(crossings([1, across(0.05)])).toMatchObject([{ onBumper: true }]);
  });

  test('a robot that touches both tapes may drive straight back over the bumper', () => {
    const back = (y: number) =>
      scene().robot('blue', BORDER - SIDE - 0.1, y, { heading: -90, ...DRIVES });
    expect(crossings([0.5, back(60)], [0.5, back(70)], [0.5, back(76)], [0.5, back(90)])).toEqual(
      [],
    );
  });

  test('a slanted way from the own half to the other one counts once, also behind the bumper', () => {
    const slanted = (x: number, y: number) =>
      scene().robot('blue', x, y, { heading: 60, ...DRIVES });
    const way = [
      [0.2, slanted(60, 88)],
      [0.2, slanted(61, 82)],
      [0.2, slanted(63, 80)],
      [0.2, slanted(66, 76)],
      [0.2, slanted(70, 68)],
      [0.2, slanted(74, 60)],
    ] as const;
    expect(crossings(...way.slice(0, 2))).toEqual([]);
    expect(crossings(...way)).toMatchObject([{ onBumper: true }]);
  });

  test('the way home over the bumper is part of the crossing over the tape', () => {
    const at = (x: number, y: number) => scene().robot('blue', x, y, { heading: -90, ...DRIVES });
    const events = crossings(
      [0.2, at(60, 50)],
      [0.2, at(66, 50)],
      [0.2, at(85, 50)],
      [0.2, at(85, 70)],
      [0.2, at(85, 78)],
      [0.2, at(85, 100)],
    );
    expect(events).toHaveLength(1);
    expect(events[0]!.onBumper).toBeUndefined();
  });
});

describe('a robot that the other one pushes onto it', () => {
  const pushed = (on: number, touching: boolean, forward = 0) => {
    const y = EDGE + AXLE - on;
    const built = scene()
      .robot('blue', 85, y, { velocity: [0, 0, touching ? -0.3 : 0], drive: { forward } })
      .robot('red', 85, touching ? y + 2 * FRONT : 125, { drive: { forward: touching ? 1 : 0 } });
    return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
  };
  const shove = [
    [0.2, pushed(-2, true)],
    [0.3, pushed(1, true)],
  ] as const;

  test('pays nothing when it drives back into the nursery', () => {
    expect(
      crossings(...shove, [1.8, pushed(1, false, -1)], [1, pushed(-1, false, -1)]).filter(
        ({ team }) => team === 'blue',
      ),
    ).toEqual([]);
  });

  test('pays when it stays, or drives on by itself', () => {
    const stays = crossings(...shove, [4, pushed(1, false, -1)]);
    expect(stays.filter(({ team }) => team === 'blue')).toHaveLength(1);
    const on = crossings(...shove, [0.6, pushed(1, false)], [0.1, pushed(4, false, 1)]);
    expect(on.filter(({ team }) => team === 'blue')).toHaveLength(1);
  });
});

test.each(ROBOTS.map(({ id }) => id))(
  '%s: touching the edge costs nothing, climbing onto it does',
  async (robotId) => {
    const world = await PhysicsWorld.create({
      pieces: [],
      robots: [{ team: 'blue', robotId, pose: { x: 0.4, z: 0.75, heading: Math.PI / 2 } }],
    });
    const judge = referee();
    const drive = (forward: number, seconds: number) =>
      Array.from({ length: seconds * world.rate }, () => {
        world.step({ blue: { ...IDLE, forward } });
        return judge.update(world.observe());
      }).flat();
    const front = () => Math.min(...world.observe().robots[0]!.footprint.map(([, z]) => z));
    const edge = BUMPER.centerZ + BUMPER.width / 2;

    const gentle = [];
    while (front() > edge - 0.002) gentle.push(...drive(0.1, 0.05));
    expect(front()).toBeGreaterThan(edge - 0.02);
    expect(gentle).toEqual([]);
    expect(drive(1, 1)).toMatchObject([{ rule: 'P-CROSS', onBumper: true }]);
    world.dispose();
  },
);
