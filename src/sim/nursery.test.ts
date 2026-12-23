import { expect, test } from 'vitest';
import { tiltAngle } from '../shared/math';
import { createRandom } from '../shared/random';
import { PLAN, rectToWorld, TAPE_WIDTH } from '../spec/field';
import { pieceHeight, pieceRadius } from '../spec/pieces';
import { fillNursery } from './nursery';

test('200 random nurseries keep the official counts, area and gaps', () => {
  const nursery = rectToWorld(PLAN.nursery);
  for (let seed = 0; seed < 200; seed++) {
    const pieces = fillNursery(createRandom(seed));
    expect(pieces.filter((piece) => piece.kind === 'block')).toHaveLength(24);
    expect(pieces.filter((piece) => piece.kind === 'cone')).toHaveLength(12);
    pieces.forEach(({ kind, position: [x, y, z], rotation }, i) => {
      const radius = pieceRadius(kind);
      expect(x - radius).toBeGreaterThanOrEqual(nursery.minX + TAPE_WIDTH);
      expect(x + radius).toBeLessThanOrEqual(nursery.maxX - TAPE_WIDTH);
      expect(z - radius).toBeGreaterThanOrEqual(nursery.minZ + TAPE_WIDTH);
      expect(z + radius).toBeLessThanOrEqual(nursery.maxZ);
      expect(y).toBeCloseTo(pieceHeight(kind) / 2, 9);
      expect(tiltAngle(rotation)).toBeLessThan(1e-6);
      for (const other of pieces.slice(i + 1)) {
        const distance = Math.hypot(other.position[0] - x, other.position[2] - z);
        expect(distance - radius - pieceRadius(other.kind)).toBeGreaterThanOrEqual(0.02 - 1e-9);
      }
    });
  }
});

test('the same seed gives the same nursery', () => {
  expect(fillNursery(createRandom(5))).toEqual(fillNursery(createRandom(5)));
  expect(fillNursery(createRandom(5))).not.toEqual(fillNursery(createRandom(6)));
});
