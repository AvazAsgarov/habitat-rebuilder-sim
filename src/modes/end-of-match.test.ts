/** The last moment of a match with real physics: a robot that is switched off changes nothing. */
import { describe, expect, test } from 'vitest';
import type { Action } from '../control/types';
import { ROBOTS } from '../robots';
import { createWorld } from '../sim';
import { standing } from '../sim/testing';
import type { PieceStart, World } from '../sim/types';
import { BUMPER, CONTAINER, CONTAINER_SPOTS } from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { Session, type MatchResult } from './index';

const NORTH = Math.PI / 2;
/** From the robot's middle to a block that lies ready for the claw. */
const REACH = 0.302;

async function start(
  x: number,
  z: number,
  pieces: readonly PieceStart[],
  robotId = 'class-bot-plus',
) {
  let world!: World;
  const session = await Session.create(
    {
      modeId: 'free-practice',
      robotId,
      level: 'medium',
      treeValue: 140,
      team: 'blue',
      seed: 1,
    },
    async () => {
      const robots = [{ team: 'blue', robotId, pose: { x, z, heading: NORTH } }] as const;
      world = await createWorld({ robots, pieces });
      return world;
    },
  );
  const run = (seconds: number, pressed: readonly Action[] = [], held: readonly Action[] = []) => {
    session.setInput({ held: new Set(held), pressed: new Set(pressed) });
    for (let i = 0; i < Math.round(seconds * world.rate); i++) session.step();
  };
  return {
    session,
    run,
    robot: () => world.observe().robots[0]!,
    height: (id: number) => world.observe().pieces[id]!.position[1],
    score: () => session.update().status.scores.blue!.total,
    pickUp(): void {
      run(1.7, ['pose:pickup-block']);
      run(0.8, ['grip']);
      run(1.3, ['pose:carry']);
      expect(session.update().status.robot.carrying).toBe(1);
    },
    end(): MatchResult {
      session.finish();
      for (let i = 0; i < 4 * world.rate; i++) {
        session.step();
        const { result } = session.update();
        if (result) return result;
      }
      throw new Error('The match did not end');
    },
  };
}

describe('at the end of a match', () => {
  test.each(ROBOTS)('$name lets the result come soon after it was switched off', async ({ id }) => {
    const { run, session } = await start(-1, -0.6, [], id);
    run(0.5, [], ['forward', 'left']);
    session.finish();
    run(1.5);
    expect(session.update().status.phase).toBe('finished');
    session.dispose();
  });

  test('an arm on its way down stops, and the held block stays in the claw', async () => {
    const { run, pickUp, height, end, session } = await start(-1, -0.6, [
      standing('block', -1, -0.6 - REACH),
    ]);
    pickUp();
    run(0.2, ['pose:pickup-block']);
    const before = height(0);
    expect(before).toBeGreaterThan(0.1);
    expect(end().score).toMatchObject({ earned: 0, items: [{ rule: 'P-HELD', points: -50 }] });
    // It moves at full speed, so it needs a moment to stop.
    expect(before - height(0)).toBeLessThan(0.03);
    session.dispose();
  });

  test('an arm above a finished tree does not come down on it', async () => {
    const [x, , z] = CONTAINER_SPOTS[1]!.position;
    const { floor } = CONTAINER;
    const { run, pickUp, robot, score, end, session } = await start(x, z + 0.94, [
      standing('block', x, z, floor),
      standing('block', x, z, floor + BLOCK.height),
      standing('cone', x, z, floor + 2 * BLOCK.height),
      standing('block', x, z + 0.94 - REACH),
    ]);
    pickUp();
    for (let i = 0; i < 400 && robot().toolPoint[2] > z + 0.07; i++) {
      run(1 / 120, [], ['forward', 'slow']);
    }
    run(0.5);
    expect(score()).toBe(140);
    // Asked at the last moment: the claw is still just clear of the cone.
    run(1 / 60, ['pose:place-1']);
    const result = end();
    expect(result.score.earned).toBe(140);
    expect(result.score.items.filter(({ points }) => points < 0)).toMatchObject([
      { rule: 'P-HELD' },
    ]);
    session.dispose();
  });

  test('a rescue that still runs moves the robot no more', async () => {
    // One piece still falls, so that the match waits longer than the rescue would.
    const { run, robot, end, session } = await start(-1, BUMPER.centerZ, [
      standing('block', 1.2, 1.2, 40),
    ]);
    run(0.1);
    session.rescue();
    run(4.93);
    expect(robot().rescueIn).toBeLessThan(0.1);
    const [x, , z] = robot().position;
    end();
    expect(robot().rescueIn).toBeNull();
    expect(Math.hypot(robot().position[0] - x, robot().position[2] - z)).toBeLessThan(0.01);
    session.dispose();
  });
});
