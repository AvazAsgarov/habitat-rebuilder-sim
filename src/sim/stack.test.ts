import { expect, test } from 'vitest';
import { fromHeading, tiltAngle } from '../shared/math';
import { createRandom } from '../shared/random';
import { CONTAINER, CONTAINER_SPOTS } from '../spec/field';
import { BLOCK, pieceHeight, type PieceKind } from '../spec/pieces';
import { run } from './testing';
import type { PieceStart } from './types';
import { PhysicsWorld } from './world';

const TREE: readonly PieceKind[] = ['block', 'block', 'cone'];
const DROP = 0.002;

test('ten trees dropped 2 mm with random offsets stand for 10 seconds, two in a container', async () => {
  const random = createRandom(11);
  const offset = (): number => (random() * 2 - 1) * 0.004;
  const pieces: PieceStart[] = [];
  for (const spot of CONTAINER_SPOTS.slice(0, 5)) {
    for (const side of [-1, 1]) {
      let base = CONTAINER.floor;
      for (const kind of TREE) {
        base += DROP;
        pieces.push({
          kind,
          position: [
            spot.position[0] + side * 0.055 + offset(),
            base + pieceHeight(kind) / 2,
            spot.position[2] + offset(),
          ],
          rotation: fromHeading(random() * 6),
        });
        base += pieceHeight(kind);
      }
    }
  }
  const world = await PhysicsWorld.create({ pieces, robots: [] });
  run(world, 0.5);
  const landed = world.observe().pieces;
  run(world, 9.5);
  const { pieces: end, contacts } = world.observe();
  end.forEach(({ kind, position, rotation, speed }, id) => {
    const below = id % 3;
    const height = CONTAINER.floor + below * BLOCK.height + pieceHeight(kind) / 2;
    expect(Math.abs(position[1] - height)).toBeLessThan(0.0015);
    expect(tiltAngle(rotation)).toBeLessThan(0.01);
    expect(speed).toBeLessThan(0.0005);
    const start = landed[id]!.position;
    expect(Math.hypot(position[0] - start[0], position[2] - start[2])).toBeLessThan(0.001);
    if (below > 0) {
      expect(contacts).toContainEqual({ a: `piece:${id - 1}`, b: `piece:${id}` });
    }
  });
  expect(JSON.stringify(contacts)).not.toContain('wall');
  world.dispose();
});
