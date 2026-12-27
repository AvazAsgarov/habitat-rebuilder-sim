/** Two robots in one match with real physics: every penalty goes to the team that earned it. */
import { afterEach, describe, expect, test } from 'vitest';
import type { Action } from '../control/types';
import { mightDisqualify } from '../rules';
import { HIT_PAUSE } from '../rules/limits';
import type { RuleEvent } from '../rules/types';
import { createWorld, IDLE } from '../sim';
import { robotOf } from '../sim/robot-of';
import { standing } from '../sim/testing';
import type { PieceStart, RobotCommand, World } from '../sim/types';
import { CONTAINER_SPOTS, toWorld, type StartPose } from '../spec/field';
import { Session, type Moment } from './index';

const EAST = 0;
const WEST = Math.PI;
const NORTH = Math.PI / 2;

/** Plan inches, as on the official field plan. */
const at = (xIn: number, yIn: number, heading: number): StartPose => {
  const [x, z] = toWorld(xIn, yIn);
  return { x, z, heading };
};

interface Orders {
  readonly blue?: readonly Action[];
  readonly red?: Partial<RobotCommand> & { readonly rescue?: boolean };
}

let session: Session | null = null;
afterEach(() => session?.dispose());

/** The student drives blue with keys, a script drives red. */
async function duel(blue: StartPose, red: StartPose, pieces: readonly PieceStart[] = []) {
  let world!: World;
  let orders: Orders = {};
  const makeWorld = async () => {
    const robotId = 'class-bot-plus';
    world = await createWorld({
      pieces,
      robots: [
        { team: 'blue', robotId, pose: blue },
        { team: 'red', robotId, pose: red },
      ],
    });
    return world;
  };
  const playing = await Session.create(
    {
      modeId: 'bot-match',
      robotId: 'class-bot-plus',
      level: 'medium',
      treeValue: 140,
      team: 'blue',
      seed: 1,
      opponent: { robotId: 'class-bot-plus', skill: 'rookie' },
    },
    makeWorld,
    () => ({
      update() {
        const { rescue = false, ...command } = orders.red ?? {};
        return { command: { ...IDLE, ...command }, rescue };
      },
    }),
  );
  session = playing;
  const events: RuleEvent[] = [];
  const moments: Moment[] = [];
  const run = (seconds: number, next: Orders = {}) => {
    orders = next;
    playing.setInput({ held: new Set(next.blue), pressed: new Set() });
    for (let i = 0; i < Math.round(seconds * world.rate); i++) playing.step();
    const update = playing.update();
    events.push(...update.events);
    moments.push(...update.moments);
    return update;
  };
  /** Plays on until something is true, at most for five seconds. */
  const until = (isTrue: () => boolean, next: Orders): void => {
    for (let i = 0; !isTrue(); i++) {
      if (i > 5 * 60) throw new Error('It did not get there');
      run(1 / 60, next);
    }
  };
  // The countdown.
  run(3);
  return {
    session: playing,
    run,
    until,
    moments,
    charged: () => events.map(({ team, rule }) => `${team} ${rule}`),
    events,
    robot: (team: 'blue' | 'red') => robotOf(world.observe(), team),
    positions: () => world.observe().pieces.map(({ position }) => position),
    robotsTouch: () =>
      world.observe().contacts.some(({ a, b }) => a.startsWith('robot') && b.startsWith('robot')),
  };
}

describe('robots that meet in the nursery', () => {
  const facing = () => duel(at(50, 111, EAST), at(91, 111, WEST));

  test('blue drives into red, which stands still', async () => {
    const { run, charged } = await facing();
    run(1, { blue: ['forward'] });
    run(0.5);
    expect(charged()).toEqual(['blue P-HIT']);
  });

  test('red drives into blue, which stands still', async () => {
    const { run, charged } = await facing();
    run(1, { red: { forward: 0.8 } });
    run(0.5);
    expect(charged()).toEqual(['red P-HIT']);
  });

  test('both drive into each other', async () => {
    const { run, charged } = await facing();
    run(1, { blue: ['forward'], red: { forward: 1 } });
    run(0.5);
    expect(charged().sort()).toEqual(['blue P-HIT', 'red P-HIT']);
  });

  test('driving into a robot that is being lifted free costs only the driver', async () => {
    const { run, charged } = await facing();
    run(0.1, { red: { rescue: true } });
    run(1, { blue: ['forward'] });
    run(0.5);
    expect(charged()).toEqual(['red P-TOUCH', 'blue P-HIT']);
  });

  test('a careful touch costs nothing', async () => {
    const { run, until, charged, robotsTouch } = await facing();
    until(robotsTouch, { red: { forward: 0.09 } });
    run(0.5);
    expect(charged()).toEqual([]);
  });

  test('a careful touch that turns into a shove costs only the robot that shoves', async () => {
    const { run, until, charged, robot, robotsTouch } = await facing();
    until(robotsTouch, { red: { forward: 0.09 } });
    run(0.5);
    const [before] = robot('blue').position;
    until(() => before - robot('blue').position[0] > 0.1, { red: { forward: 0.8 } });
    run(0.5);
    expect(charged()).toEqual(['red P-HIT']);
  });

  test('a robot that is pushed into the other lane does not pay for being there', async () => {
    const { run, until, charged, robot } = await duel(at(84, 111, WEST), at(50, 111, EAST));
    const [line] = toWorld(100.5, 0);
    const front = () => Math.max(...robot('blue').footprint.map(([x]) => x));
    until(() => front() > line + 0.05, { red: { forward: 1 } });
    run(0.5);
    expect(charged()).toEqual(['red P-HIT']);
  });

  test('from the second hit on, a real referee might disqualify', async () => {
    const { run, events } = await facing();
    run(1, { blue: ['forward'] });
    run(1.2, { blue: ['back'] });
    run(1.5, { blue: ['forward'] });
    run(0.3);
    const hits = events.filter(({ rule }) => rule === 'P-HIT');
    expect(hits.map(({ team, count }) => [team, count])).toEqual([
      ['blue', 1],
      ['blue', 2],
    ]);
    expect(hits.map(mightDisqualify)).toEqual([false, true]);
  });

  test('ramming again within a second is a second hit, with the same warning', async () => {
    const { run, until, events, robot, robotsTouch } = await facing();
    const distance = () => robot('red').position[0] - robot('blue').position[0];
    let [apart, longest] = [0, 0];
    const touchesAgain = () => {
      apart = robotsTouch() ? 0 : apart + 1 / 60;
      longest = Math.max(longest, apart);
      return apart === 0;
    };
    until(robotsTouch, { blue: ['forward'] });
    const met = distance();
    until(() => !touchesAgain() && distance() > met + 0.08, { blue: ['back'] });
    until(touchesAgain, { blue: ['forward'] });
    expect(longest).toBeLessThan(HIT_PAUSE);
    run(0.3);
    const hits = events.filter(({ rule }) => rule === 'P-HIT');
    expect(hits.map(({ team }) => team)).toEqual(['blue', 'blue']);
    expect(hits.map(mightDisqualify)).toEqual([false, true]);
  });

  test('a robot that still rolls into the other one after 0:00 is not charged', async () => {
    const { run, until, session: playing, charged, robot, robotsTouch } = await facing();
    const red = robot('red').position[0];
    until(() => red - robot('blue').position[0] < 0.75, { blue: ['forward'] });
    expect(robotsTouch()).toBe(false);
    playing.finish();
    run(0.5);
    expect(robotsTouch()).toBe(true);
    const { result } = run(3);
    expect(charged()).toEqual([]);
    expect([result!.score.total, result!.opponent!.score.total]).toEqual([0, 0]);
  });
});

test('each team pays for its own way over the border', async () => {
  const { run, charged } = await duel(at(56, 55, EAST), at(85, 25, WEST));
  run(1, { blue: ['forward'] });
  expect(charged()).toEqual(['blue P-CROSS']);
  run(1, { red: { forward: 0.7 } });
  expect(charged()).toEqual(['blue P-CROSS', 'red P-CROSS']);
});

test('pieces that blue pushes out of the nursery count for the side they end up on', async () => {
  const [x, z] = toWorld(95, 105);
  const { run, until, charged, positions, moments } = await duel(
    at(78, 105, EAST),
    at(129, 129, NORTH),
    [-0.15, -0.05, 0.05, 0.15].map((side) => standing('cone', x, z + side)),
  );
  const [line] = toWorld(100.5, 0);
  // Red has to be on the move: what comes to a robot that stands still costs its team nothing.
  const red = { turn: 0.3 };
  // Blue brakes 2 cm early: robot and cones still slide 3 cm, so only the cones get over the line.
  const isOver = () => positions().every(([ahead]) => ahead > line - 0.02);
  until(isOver, { blue: ['forward', 'slow'], red });
  run(0.25, { blue: ['back', 'slow'], red });
  const { status } = run(1, { red });
  expect(charged()).toEqual(['red P-FIELD']);
  expect(status.scores.blue!.total).toBe(0);
  expect(status.scores.red!.total).toBe(-300 - 4 * 50);
  expect(status.robot.loose).toBe(0);
  expect(moments.filter(({ team }) => team === 'blue')).toEqual([]);
});

test('a block that lands in the wrong container helps the team that owns it', async () => {
  const [x, , z] = CONTAINER_SPOTS.find((spot) => spot.team === 'red')!.position;
  const { run, moments } = await duel(at(12, 129, NORTH), at(129, 129, NORTH), [
    standing('block', x, z, 0.08),
  ]);
  const { status } = run(1.5);
  expect(moments).toMatchObject([
    { kind: 'gain', team: 'red', rule: 'S-BLOCK1', points: 10 },
    { kind: 'lead', team: 'red' },
  ]);
  expect(status.scores).toMatchObject({ blue: { total: 0 }, red: { total: 10 } });
});
