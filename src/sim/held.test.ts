import { expect, test } from 'vitest';
import { heldPieces } from './held';
import type { SimBody } from './jolt/body';
import { LAYER } from './jolt/engine';

const body = (ref: string, layer: number) => ({ ref, layer }) as unknown as SimBody;
const block = body('piece:0', LAYER.piece);
const cone = body('piece:1', LAYER.piece);
const mat = body('mat', LAYER.ground);
const finger = () => body('robot:blue:mechanism', LAYER.blue);
const [left, lowLeft, right] = [finger(), finger(), finger()];
const robot = new Set([left, lowLeft, right]);
const fingers = new Map([
  [left, 'left'],
  [lowLeft, 'left'],
  [right, 'right'],
]);
const held = (...pairs: [SimBody, SimBody][]) => heldPieces(pairs, robot, fingers);

test('a piece between both sides of the claw is held, also while it stands on the mat', () => {
  expect(held([block, mat], [block, left], [block, right])).toEqual(new Set([block]));
});

test('two fingers of the same side only push', () => {
  expect(held([block, mat], [block, left], [block, lowLeft])).toEqual(new Set());
});

test('what stands on a held piece goes along', () => {
  expect(held([block, left], [block, right], [cone, block])).toEqual(new Set([block, cone]));
});
