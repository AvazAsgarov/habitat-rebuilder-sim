import { expect, test } from 'vitest';
import { getRobot } from '../robots';
import { createRandom } from '../shared/random';
import { BLOCK, CONE } from '../spec/pieces';
import { fillNursery } from './nursery';
import { ROBOT, standing } from './testing';
import { IDLE, type RobotCommand, type WorldSetup } from './types';
import { PhysicsWorld } from './world';

const SETUP: WorldSetup = {
  pieces: [standing('cone', -0.7, 0.9), ...fillNursery(createRandom(5))].slice(0, 36),
  robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1.05, z: 0.9, heading: 0 } }],
};

const WILD_POSES = ['pickup-block', 'pickup-cone', 'carry', 'place-1', 'place-cone'] as const;

/** Drives into the pieces, grabs, turns and lets go, always the same way. */
function command(tick: number): RobotCommand {
  const phase = Math.floor(tick / 60) % 6;
  return {
    ...IDLE,
    forward: [0.6, 0, -0.5, 0.8, 0, -0.3][phase]!,
    turn: [0, 0, 0.6, 0.2, -0.7, 0][phase]!,
    grip: phase >= 1 && phase < 5,
    pose: tick % 360 === 0 ? 'pickup-cone' : tick % 360 === 120 ? 'carry' : null,
  };
}

function play(world: PhysicsWorld, seconds: number): string {
  for (let i = 0; i < seconds * world.rate; i++) {
    const { tick } = world.observe();
    if (tick === 700) world.rescue('blue');
    world.step({ blue: command(tick) });
  }
  return JSON.stringify(world.observe());
}

test('the same setup and commands give the same final state', async () => {
  const [one, two] = [await PhysicsWorld.create(SETUP), await PhysicsWorld.create(SETUP)];
  const end = play(one, 14);
  expect(play(two, 14)).toBe(end);
  expect(end).not.toBe(play(one, 1));
  one.dispose();
  two.dispose();
});

test('a saved moment has the same future every time, also in the middle of a rescue', async () => {
  const world = await PhysicsWorld.create(SETUP);
  for (const seconds of [1.3, 5.2]) {
    play(world, seconds);
    const now = JSON.stringify(world.observe());
    const saved = world.save();
    const future = play(world, 5);
    for (let again = 0; again < 2; again++) {
      world.restore(saved);
      expect(JSON.stringify(world.observe())).toBe(now);
      expect(play(world, 5)).toBe(future);
    }
    world.restore(saved);
    saved.release();
  }
  world.dispose();
});

test('a saved moment has the same future while a robot presses a cone on the wall', async () => {
  const world = await PhysicsWorld.create({
    pieces: [standing('cone', -1.24, 0.92), standing('block', -1.4, 0.8)],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1, z: 0.9, heading: 0 } }],
  });
  const back = (steps: number): string => {
    for (let i = 0; i < steps; i++) world.step({ blue: { ...IDLE, forward: -1, turn: 0.1 } });
    return JSON.stringify(world.observe());
  };
  for (let moment = 0; moment < 12; moment++) {
    back(9);
    const saved = world.save();
    const future = back(40);
    world.restore(saved);
    expect(back(40)).toBe(future);
    world.restore(saved);
    saved.release();
  }
  world.dispose();
});

test('several saved moments live side by side; a released one is refused', async () => {
  const world = await PhysicsWorld.create(SETUP);
  const first = world.save();
  play(world, 1);
  const second = world.save();
  const later = JSON.stringify(world.observe());
  world.restore(first);
  expect(world.observe().tick).toBe(0);
  world.restore(second);
  expect(JSON.stringify(world.observe())).toBe(later);
  first.release();
  first.release();
  expect(() => world.restore(first)).toThrow('released');
  const other = await PhysicsWorld.create(SETUP);
  expect(() => other.restore(second)).toThrow('another world');
  other.dispose();
  world.dispose();
});

test('worlds and saved moments give all their memory back', async () => {
  const heap = async (): Promise<number> => {
    const world = await PhysicsWorld.create(SETUP);
    const { jolt } = world['engine'];
    for (let i = 0; i < 20; i++) world.save();
    play(world, 0.2);
    world.dispose();
    return jolt.JoltInterface.prototype.sGetFreeMemory();
  };
  await heap();
  const free = await heap();
  for (let i = 0; i < 5; i++) await heap();
  expect(free - (await heap())).toBeLessThan(20_000);
});

test('frame writes the same places into the arrays it gets', async () => {
  const world = await PhysicsWorld.create(SETUP);
  const frame = world.frame();
  expect(frame.pieces).toHaveLength(36 * 7);
  expect(frame.robots[0]).toHaveLength(world['robots'][0]!.body.bodies.length * 7);
  play(world, 0.5);
  expect(world.frame(frame)).toBe(frame);
  expect(frame).toEqual(world.frame());
  const { position, rotation } = world.observe().pieces[3]!;
  expect([...frame.pieces.slice(21, 28)]).toEqual([...position, ...rotation]);
  world.dispose();
});

test('a frame shows the dents of the foam under a robot, also after a restore', async () => {
  const { wheels } = getRobot('class-bot-plus');
  const start = { x: -1.3, z: 0.9 };
  const wheelPath = start.z + wheels[0]!.at[2];
  const world = await PhysicsWorld.create({
    pieces: [
      {
        kind: 'block',
        position: [start.x + 0.4, BLOCK.height / 2, wheelPath],
        rotation: [0, 0, 0, 1],
      },
      { kind: 'cone', position: [1, CONE.height / 2, 0.6], rotation: [0, 0, 0, 1] },
    ],
    robots: [{ team: 'blue', robotId: 'class-bot-plus', pose: { ...start, heading: 0 } }],
  });
  const before = world.save();
  expect(world.frame().dents).toBeUndefined();
  const frame = world.frame();
  for (let i = 0; i < 2 * world.rate; i++) {
    world.step({ blue: { ...IDLE, forward: 0.4, pose: i === 0 ? 'carry' : null } });
  }
  expect(world.frame(frame).dents).toHaveLength(2 * 6);
  const [block, cone] = [frame.dents!.slice(0, 6), frame.dents!.slice(6)];
  expect(Math.hypot(...block.slice(3))).toBeGreaterThan(0.0001);
  expect(Math.hypot(...block.slice(0, 3))).toBeGreaterThan(BLOCK.height / 4);
  expect([...cone]).toEqual([0, 0, 0, 0, 0, 0]);
  world.restore(before);
  expect(world.frame(frame).dents).toBeUndefined();
  world.dispose();
});

test('after a restore the contacts come in the same order', async () => {
  const setup: WorldSetup = {
    pieces: fillNursery(createRandom(0)),
    robots: [
      { team: 'blue', robotId: 'class-bot-plus', pose: { x: -0.55, z: 0.5, heading: 0 } },
      { team: 'red', robotId: 'tree-lifter', pose: { x: 0.55, z: 0.6, heading: Math.PI } },
    ],
  };
  const [plain, restored] = [await PhysicsWorld.create(setup), await PhysicsWorld.create(setup)];
  const random = createRandom(100);
  const wild = (): RobotCommand => ({
    ...IDLE,
    forward: random() * 2 - 1,
    turn: random() * 2 - 1,
    grip: random() < 0.5,
    pose: random() < 0.5 ? WILD_POSES[Math.floor(random() * WILD_POSES.length)]! : null,
  });
  const script: Parameters<PhysicsWorld['step']>[0][] = [];
  while (script.length < 600) script.push(...Array(40).fill({ blue: wild(), red: wild() }));
  for (let tick = 0; tick < 480; tick++) {
    if (tick % 50 === 25) {
      const saved = restored.save();
      for (let i = 0; i < 40; i++) restored.step(script[tick + i]!);
      restored.restore(saved);
      saved.release();
    }
    plain.step(script[tick]!);
    restored.step(script[tick]!);
    expect(restored.observe().contacts, `step ${tick}`).toEqual(plain.observe().contacts);
  }
  plain.dispose();
  restored.dispose();
});

test('the state shows what the drive motors are ordered to do, and nothing once they brake', async () => {
  const world = await PhysicsWorld.create(SETUP);
  const drive = (command?: Partial<RobotCommand>) => {
    world.step(command ? { blue: { ...IDLE, ...command } } : {});
    return world.observe().robots[0]!.drive;
  };
  expect(drive({ forward: -0.4, turn: 3 })).toEqual({ forward: -0.4, turn: 1 });
  expect(drive({ pose: 'carry' })).toEqual({ forward: 0, turn: 0 });
  drive({ forward: 1 });
  expect(drive()).toEqual({ forward: 0, turn: 0 });
  world.rescue('blue');
  expect(drive({ forward: 1 })).toEqual({ forward: 0, turn: 0 });
  world.dispose();
});
