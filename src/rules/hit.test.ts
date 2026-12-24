/**
 * P-HIT with the real physics. The engine brakes two robots a few steps before their contact shows
 * up, which scenes built by hand cannot tell us.
 */
import { expect, test } from 'vitest';
import { IDLE, type RobotCommand } from '../sim/types';
import type { StartPose } from '../spec/field';
import { PhysicsWorld } from '../sim/world';
import { Referee } from './index';

const SECOND = 120;

interface Meeting {
  readonly robotId?: string;
  readonly blue: StartPose;
  readonly red: StartPose;
  /** What the drivers do after a second of rest, by the seconds since then. Red may be parked. */
  readonly drive: (time: number) => { blue: RobotCommand; red?: RobotCommand };
  readonly seconds?: number;
}

/** Lets two robots meet and returns who was charged for what. */
async function meet(meeting: Meeting): Promise<string[]> {
  const { robotId = 'class-bot-plus', blue, red, drive, seconds = 2 } = meeting;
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
    world.step(time < 0 ? { blue: { ...IDLE, pose: i ? null : 'pickup-cone' } } : drive(time));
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
