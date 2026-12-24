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

/** Two robots; blue gets the command after a second of rest. Returns who was charged for what. */
async function meet(
  robotId: string,
  [blue, red]: readonly [StartPose, StartPose],
  command: RobotCommand,
): Promise<string[]> {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'blue', robotId, pose: blue },
      { team: 'red', robotId: 'class-bot-plus', pose: red },
    ],
  });
  const referee = new Referee({ treeValue: 140 });
  const charged: string[] = [];
  const step = (blueCommand: RobotCommand): void => {
    world.step({ blue: blueCommand });
    for (const { rule, team } of referee.update(world.observe())) {
      if (rule === 'P-HIT') charged.push(team);
    }
  };
  step({ ...IDLE, pose: 'pickup-cone' });
  for (let i = 1; i < SECOND; i++) step(IDLE);
  for (let i = 0; i < 2 * SECOND; i++) step(command);
  world.dispose();
  return charged;
}

test('the same crash counts from every distance', async () => {
  const start: StartPose = { x: -0.9, z: 0.9, heading: 0 };
  for (const forward of [0.15, 0.4]) {
    for (const millimetres of [0, 1, 2, 3, 4]) {
      // Red shows its back, so that drivetrain meets claw or drivetrain in the same way each time.
      const red: StartPose = { x: -0.15 + millimetres / 1000, z: 0.9, heading: 0 };
      expect(await meet('class-bot-plus', [start, red], { ...IDLE, forward })).toEqual(['blue']);
    }
  }
});

test('a crash slower than the limit is a gentle touch', async () => {
  const start: StartPose = { x: -0.9, z: 0.9, heading: 0 };
  const red: StartPose = { x: -0.15, z: 0.9, heading: 0 };
  // Blue is too weak at this power to move red, so it is not a push either.
  expect(await meet('class-bot-plus', [start, red], { ...IDLE, forward: 0.05 })).toEqual([]);
});

test('every robot is charged when it swings its claw into the other one', async () => {
  const [blue, red]: [StartPose, StartPose] = [
    { x: -0.6, z: 0.9, heading: 0 },
    { x: -0.7, z: 0.38, heading: 0 },
  ];
  for (const robotId of ['class-bot-plus', 'tree-lifter']) {
    expect(await meet(robotId, [blue, red], { ...IDLE, turn: 1 })).toEqual(['blue']);
    expect(await meet(robotId, [blue, red], IDLE)).toEqual([]);
  }
});
