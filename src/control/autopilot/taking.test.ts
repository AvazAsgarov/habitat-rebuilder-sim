/** Which piece the automatic driver goes for, and what it does when it cannot get one. */
import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { createWorld } from '../../sim';
import { standing } from '../../sim/testing';
import type { PieceStart, WorldState } from '../../sim/types';
import { FIELD_SIZE } from '../../spec/field';
import { Autopilot } from '.';

const ROBOT = 'roller-tube';
/** It looks at the back wall. */
const START = { x: -0.6, z: 1.1, heading: -Math.PI / 2 };
const WALL = FIELD_SIZE / 2;

type Look = (state: WorldState) => WorldState;

/** Plays until the robot holds a piece. The driver sees the world through `look`. */
async function takeFirst(pieces: PieceStart[], seconds: number, look: Look = (state) => state) {
  const world = await createWorld({
    pieces,
    robots: [{ team: 'blue', robotId: ROBOT, pose: START }],
  });
  const autopilot = new Autopilot(getRobot(ROBOT), 'blue');
  let held: readonly number[] = [];
  while (held.length === 0 && world.observe().time < seconds) {
    autopilot.next(look(world.observe()));
    world.step({ blue: autopilot.command });
    const { pieces } = world.observe();
    held = pieces.filter(({ position }) => position[1] > 0.2).map(({ id }) => id);
  }
  world.dispose();
  const misses = autopilot.journal.mishaps.filter(({ kind }) => kind === 'missed').length;
  return { held, misses };
}

/** Its eyes show this piece beside its true place, so the hand misses it every time. */
const seesWrongly =
  (id: number, until = Infinity): Look =>
  (state) =>
    state.time > until
      ? state
      : {
          ...state,
          pieces: state.pieces.map((piece) => {
            const [x, y, z] = piece.position;
            return piece.id === id ? { ...piece, position: [x + 0.08, y, z] as const } : piece;
          }),
        };

test('it leaves a cone at the wall that the tube cannot come down on', async () => {
  // The chains of the tube reach 9 cm ahead. They lean on the wall, and the tube hangs over the cone.
  const atTheWall = standing('cone', START.x, WALL - 0.052);
  const inTheOpen = standing('cone', 0.2, 1.2);
  expect(await takeFirst([atTheWall, inTheOpen], 20)).toEqual({ held: [1], misses: 0 });
});

test('after two misses it takes another cone, also when that one is hard to get', async () => {
  const [x, z] = [0.3, 1.3];
  const around = [-0.11, 0.11].flatMap((beside) => [
    standing('block', x + beside, z),
    standing('block', x, z + beside),
  ]);
  const cones = [standing('cone', START.x, 1.5), standing('cone', x, z)];
  const { held, misses } = await takeFirst([...cones, ...around], 40, seesWrongly(0));
  expect(held).toEqual([1]);
  expect(misses).toBe(2);
});

test('when nothing else is left, it comes back to a cone that it had given up', async () => {
  const { held, misses } = await takeFirst(
    [standing('cone', START.x, 1.5)],
    40,
    seesWrongly(0, 12),
  );
  expect(held).toEqual([0]);
  expect(misses).toBeGreaterThanOrEqual(2);
});
