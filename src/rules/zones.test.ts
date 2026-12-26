import { expect, test } from 'vitest';
import type { Vec2 } from '../shared/math';
import { createRandom } from '../shared/random';
import { gapBetween, overlaps } from './zones';

const RECT = { minX: -0.4, maxX: 0.6, minZ: 0.2, maxZ: 0.9 };
const CORNERS: readonly Vec2[] = [
  [RECT.minX, RECT.minZ],
  [RECT.minX, RECT.maxZ],
  [RECT.maxX, RECT.maxZ],
  [RECT.maxX, RECT.minZ],
];

/** A robot of 30 by 20 cm, seen from above. */
const boxAt = (x: number, z: number, angle: number): Vec2[] =>
  [
    [-0.15, -0.1],
    [-0.15, 0.1],
    [0.15, 0.1],
    [0.15, -0.1],
  ].map(([along, across]): Vec2 => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return [x + along! * cos - across! * sin, z + along! * sin + across! * cos];
  });

test('the quick look before the exact one never changes the answer', () => {
  const random = createRandom(5);
  const answers = { yes: 0, no: 0 };
  const wrong: Vec2[][] = [];
  for (let i = 0; i < 5000; i++) {
    const x = RECT.minX - 0.3 + random() * 1.6;
    const outline = boxAt(x, RECT.minZ - 0.3 + random() * 1.3, random() * Math.PI);
    const isOver = gapBetween(outline, CORNERS) < 0;
    if (overlaps(outline, RECT) !== isOver) wrong.push(outline);
    answers[isOver ? 'yes' : 'no'] += 1;
  }
  expect(wrong).toEqual([]);
  expect(Math.min(answers.yes, answers.no)).toBeGreaterThan(1000);
});

test('touching from outside is not over it, one thousandth of a millimetre is', () => {
  const above = (gap: number): Vec2[] => [
    [0, RECT.maxZ + gap],
    [0.3, RECT.maxZ + gap],
    [0.15, RECT.maxZ + 0.2],
  ];
  expect(overlaps(above(0), RECT)).toBe(false);
  expect(overlaps(above(-1e-6), RECT)).toBe(true);
});

test('a corner may lie beside a corner without being over the rectangle', () => {
  const box = boxAt(RECT.maxX + 0.12, RECT.maxZ + 0.12, Math.PI / 4);
  expect(Math.min(...box.map(([x]) => x))).toBeLessThan(RECT.maxX);
  expect(Math.min(...box.map(([, z]) => z))).toBeLessThan(RECT.maxZ);
  expect(overlaps(box, RECT)).toBe(false);
});
