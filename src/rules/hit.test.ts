/**
 * P-HIT with the real physics. The engine brakes two robots a few steps before their contact shows
 * up, which scenes built by hand cannot tell us.
 */
import { expect, test } from 'vitest';
import { headingOf } from '../shared/math';
import { IDLE, type RobotCommand, type RobotState } from '../sim/types';
import type { StartPose } from '../spec/field';
import { standing } from '../sim/testing';
import { PhysicsWorld } from '../sim/world';
import { Referee } from './index';
import { gapBetween, sideAt } from './zones';

const SECOND = 120;

interface Meeting {
  readonly robotId?: string;
  readonly blue: StartPose;
  readonly red: StartPose;
  /** What the drivers do after a second of rest, by the seconds since then. Red may be parked. */
  readonly drive: (
    time: number,
    robots: readonly RobotState[],
  ) => { blue: RobotCommand; red?: RobotCommand };
  readonly seconds?: number;
  /** Seconds after which somebody asks for blue to be rescued. */
  readonly rescue?: number;
}

/** Lets two robots meet and returns who was charged for what. */
async function meet(meeting: Meeting): Promise<string[]> {
  const { robotId = 'class-bot-plus', blue, red, drive, seconds = 2, rescue } = meeting;
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'blue', robotId, pose: blue },
      { team: 'red', robotId: 'class-bot-plus', pose: red },
    ],
  });
  const referee = new Referee({ treeValue: 140 });
  const charged: string[] = [];
  for (let i = 0; i < (1 + seconds) * SECOND; i++) {
    const time = i / SECOND - 1;
    if (rescue !== undefined && i === Math.round((1 + rescue) * SECOND)) world.rescue('blue');
    world.step(
      time < 0
        ? { blue: { ...IDLE, pose: i ? null : 'pickup-cone' } }
        : drive(time, world.observe().robots),
    );
    for (const { rule, team } of referee.update(world.observe())) charged.push(`${team} ${rule}`);
  }
  world.dispose();
  return charged;
}

test('the same crash counts from every distance', async () => {
  const start: StartPose = { x: -0.9, z: 0.9, heading: 0 };
  for (const forward of [0.15, 0.4]) {
    for (const millimetres of [0, 1, 2, 3, 4]) {
      // Red shows its back, so that drivetrain meets claw or drivetrain in the same way each time.
      const red: StartPose = { x: -0.15 + millimetres / 1000, z: 0.9, heading: 0 };
      const drive = () => ({ blue: { ...IDLE, forward } });
      expect(await meet({ blue: start, red, drive })).toContain('blue P-HIT');
    }
  }
});

test(
  'one ram counts once, however the robots jump apart after it',
  { timeout: 60_000 },
  async () => {
    for (const robotId of ['class-bot-plus', 'tree-lifter', 'roller-tube']) {
      for (const heading of [0, Math.PI / 2, Math.PI]) {
        for (const forward of [0.3, 1]) {
          const charged = await meet({
            robotId,
            blue: { x: -0.95, z: 0.9, heading: 0 },
            red: { x: 0.05, z: 0.95, heading },
            // The key stays down, so blue catches up with whatever it has pushed away.
            drive: () => ({ blue: { ...IDLE, forward } }),
            seconds: 1.6,
          });
          const hits = charged.filter((charge) => charge.endsWith('P-HIT'));
          expect(hits, `${robotId} at ${forward}, red turned ${heading}`).toEqual(['blue P-HIT']);
        }
      }
    }
  },
);

test('a robot that backs off by 10 cm and rams again pays each time', async () => {
  let rams = 0;
  let isBack = true;
  const charged = await meet({
    // Both show their backs, so that the two drivetrains meet.
    blue: { x: -0.95, z: 0.9, heading: Math.PI },
    red: { x: -0.25, z: 0.9, heading: 0 },
    drive: (_, [blue, red]) => {
      const room = gapBetween(blue!.footprint, red!.footprint);
      if (isBack && room < 0.005) rams += 1;
      isBack = isBack ? room >= 0.005 : room > 0.1;
      return { blue: { ...IDLE, forward: isBack ? -1 : 1 } };
    },
    seconds: 3,
  });
  expect(rams).toBeGreaterThan(2);
  const hits = charged.filter((charge) => charge.endsWith('P-HIT'));
  expect(hits).toEqual(Array(rams).fill('blue P-HIT'));
});

test('a victim that drives off and comes back does not pay for the shove that follows', async () => {
  for (const heading of [0, Math.PI]) {
    const ahead = heading === 0 ? 1 : -1;
    const charged = await meet({
      blue: { x: 0.12, z: 0.8, heading },
      red: { x: -0.45, z: 0.8, heading: Math.PI },
      // Red rams it, waits, and shoves it into its own lane. Blue goes away and back in between.
      drive: (time) => ({
        red: { ...IDLE, forward: time < 0.7 ? -0.6 : time < 1.9 ? 0 : -0.8 },
        blue: {
          ...IDLE,
          forward:
            ahead * (time < 0.9 ? 0 : time < 1.15 ? 1 : time < 1.65 ? -1 : time < 1.9 ? 0 : 0.6),
        },
      }),
      seconds: 4,
    });
    expect(charged.slice(0, 1), `heading ${heading}`).toEqual(['red P-HIT']);
    expect(charged.slice(1), `heading ${heading}`).not.toContain('blue P-CROSS');
  }
});

test('a parked robot that is shoved through a row of blocks does not pay for them', async () => {
  const world = await PhysicsWorld.create({
    pieces: [0.62, 0.74, 0.86, 0.98].map((z) => standing('block', 0.735, z)),
    robots: [
      { team: 'blue', robotId: 'class-bot-plus', pose: { x: -0.15, z: 0.8, heading: 0 } },
      { team: 'red', robotId: 'class-bot-plus', pose: { x: 0.45, z: 0.8, heading: Math.PI } },
    ],
  });
  const referee = new Referee({ treeValue: 140 });
  for (let i = 0; i < 3 * SECOND; i++) {
    world.step({ blue: { ...IDLE, forward: i < 1.2 * SECOND ? 0.7 : 0 }, red: IDLE });
    referee.update(world.observe());
  }
  const state = world.observe();
  const brought = state.pieces.filter(({ position: [x, , z] }) => sideAt(x, z) === 'red');
  expect(brought.length).toBeGreaterThan(0);
  expect(referee.score(state, 'red').total).toBe(0);
  world.dispose();
});

test('a crash slower than the limit is a gentle touch', async () => {
  const charged = await meet({
    blue: { x: -0.9, z: 0.9, heading: 0 },
    red: { x: -0.15, z: 0.9, heading: 0 },
    // Blue is too weak at this power to move red, so it is not a push either.
    drive: () => ({ blue: { ...IDLE, forward: 0.05 } }),
  });
  expect(charged).toEqual([]);
});

test('every robot is charged when it swings its claw into the other one', async () => {
  const places = {
    blue: { x: -0.35, z: 1, heading: 0 },
    red: { x: -0.45, z: 0.48, heading: 0 },
  };
  for (const robotId of ['class-bot-plus', 'tree-lifter']) {
    const swing = await meet({ ...places, robotId, drive: () => ({ blue: { ...IDLE, turn: 1 } }) });
    expect(swing.filter((charge) => charge.endsWith('P-HIT'))).toEqual(['blue P-HIT']);
    const still = await meet({ ...places, robotId, drive: () => ({ blue: IDLE }) });
    expect(still.filter((charge) => charge.endsWith('P-HIT'))).toEqual([]);
  }
});

test('a robot that hooks the parked opponent and pulls it over the border pays alone', async () => {
  const charged = await meet({
    blue: { x: -0.1, z: 0.95, heading: 0 },
    red: { x: 0.35, z: 0.95, heading: Math.PI },
    drive: (time) => ({ blue: { ...IDLE, grip: true, forward: time < 0.5 ? 0 : -0.4 } }),
    seconds: 4,
  });
  expect(charged.filter((charge) => charge.startsWith('red'))).toEqual([]);
  expect(charged).toContain('blue P-HIT');
});

test('two robots that leave the nursery side by side and rub against each other pay nothing', async () => {
  const both = { ...IDLE, forward: 0.2 };
  const charged = await meet({
    blue: { x: -0.21, z: 1.35, heading: Math.PI / 2 - 0.05 },
    red: { x: 0.21, z: 1.35, heading: Math.PI / 2 + 0.05 },
    drive: () => ({ blue: both, red: both }),
  });
  expect(charged).toEqual([]);
});

test('one nudge over the border does not open the other side', async () => {
  const charged = await meet({
    blue: { x: -0.25, z: -0.5, heading: 0 },
    red: { x: -1.05, z: -0.5, heading: 0 },
    // Red pushes for a moment; then blue drives on alone.
    drive: (time) =>
      time < 1.4
        ? { blue: IDLE, red: { ...IDLE, forward: 0.3 } }
        : { blue: { ...IDLE, forward: 0.4 } },
    seconds: 4,
  });
  expect(charged.filter((charge) => charge.endsWith('P-HIT'))).toEqual(['red P-HIT']);
  expect(charged).toContain('blue P-CROSS');
});

test('a robot that was shoved over the border may turn round on the spot and drive home', async () => {
  let shoved = Infinity;
  const charged = await meet({
    blue: { x: -0.23, z: -0.6, heading: Math.PI / 2 },
    red: { x: -0.95, z: -0.6, heading: 0 },
    drive: (time, [blue]) => {
      // Blue looks away from the drivers and is shoved sideways. The short way home is to the left.
      if (shoved === Infinity && blue!.position[0] > -0.14) shoved = time;
      if (time < shoved) return { blue: IDLE, red: { ...IDLE, forward: 0.6 } };
      const looksHome = Math.cos(headingOf(blue!.rotation)) < -0.9;
      const home = looksHome ? { ...IDLE, forward: 0.5 } : { ...IDLE, turn: 0.3 };
      const gone = time > shoved + 1.6;
      return {
        blue: time < shoved + 0.4 || gone ? IDLE : home,
        red: { ...IDLE, forward: gone ? 0 : -0.5 },
      };
    },
    seconds: 3,
  });
  expect(charged.filter((charge) => charge.startsWith('blue'))).toEqual([]);
  expect(charged).toContain('red P-HIT');
});

test('a driver who hammers on the keys while he is shoved over the border pays nothing', async () => {
  // Where in its stroke the shove finds the robot must not matter, so the slow one starts twice.
  for (const [times, forward, stroke] of [
    [2, 1, 0],
    [2, 1, 1],
    [4, 0.5, 0],
    [8, 1, 0],
  ] as const) {
    let touched = Infinity;
    const charged = await meet({
      blue: { x: -0.4, z: -0.6, heading: 0 },
      red: { x: -1, z: -0.6, heading: 0 },
      drive: (time, [blue]) => {
        if (touched === Infinity && blue!.position[0] > -0.399) touched = time;
        if (touched === Infinity) return { blue: IDLE, red: { ...IDLE, forward: 0.08 } };
        const ahead = Math.floor((time - touched) * times * 2 + stroke) % 2 === 1;
        return {
          blue: { ...IDLE, forward: ahead ? forward : -forward },
          red: { ...IDLE, forward: 1 },
        };
      },
      seconds: 4,
    });
    expect(charged, `${times} times a second`).toContain('red P-HIT');
    expect(charged.filter((charge) => charge.startsWith('blue'))).toEqual([]);
  }
});

test('a robot that is held against the wall may push itself free', async () => {
  const charged = await meet({
    blue: { x: -0.5, z: 1.55, heading: -Math.PI / 2 },
    red: { x: -0.5, z: 0.85, heading: -Math.PI / 2 },
    // Red closes in and keeps its key down. Then blue backs out and moves red more than a metre.
    drive: (time) => ({
      blue: { ...IDLE, forward: time < 3.5 ? 0 : -1 },
      red: { ...IDLE, forward: 0.12 },
    }),
    seconds: 5.5,
  });
  expect(charged).toEqual(['red P-HIT']);
});

test('a robot that is caught by a claw may drive away with the other one behind it', async () => {
  const charged = await meet({
    blue: { x: -0.6, z: 0.95, heading: 0 },
    red: { x: -0.1, z: 0.95, heading: Math.PI },
    // Blue closes its claw on red and does nothing more.
    drive: (time) => ({
      blue: { ...IDLE, grip: time > 0.2 },
      red: { ...IDLE, forward: time > 1.2 ? 0.3 : 0 },
    }),
    seconds: 2.5,
  });
  expect(charged).toEqual([]);
});

test('a rescue does not hide the roll over the border', async () => {
  const roll = (rescue: number) =>
    meet({
      blue: { x: -1.1, z: -0.6, heading: 0 },
      red: { x: 1.3, z: 0.9, heading: 0 },
      drive: () => ({ blue: { ...IDLE, forward: 1 } }),
      seconds: 1.7,
      rescue,
    });
  expect(await roll(0.75)).toEqual(['blue P-TOUCH', 'blue P-CROSS']);
  expect(await roll(0.4)).toEqual(['blue P-TOUCH']);
});

test('a shove through a loose cone is a shove', async () => {
  const world = await PhysicsWorld.create({
    pieces: [standing('cone', -0.05, 0.9)],
    robots: [
      { team: 'blue', robotId: 'class-bot-plus', pose: { x: -0.75, z: 0.9, heading: Math.PI } },
      { team: 'red', robotId: 'class-bot-plus', pose: { x: 0.25, z: 0.9, heading: 0 } },
    ],
  });
  const referee = new Referee({ treeValue: 140 });
  const events = Array.from({ length: 3 * SECOND }, () => {
    world.step({ blue: { ...IDLE, forward: -0.3 } });
    return referee.update(world.observe());
  }).flat();
  expect(world.observe().robots[1]!.position[0]).toBeGreaterThan(0.4);
  expect(events.map(({ team, rule }) => `${team} ${rule}`)).toEqual(['blue P-HIT']);
  world.dispose();
});
