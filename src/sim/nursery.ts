/** Fills the Shared Nursery at random, as the referees do before a match. */
import { fromHeading, type Vec3 } from '../shared/math';
import type { Random } from '../shared/random';
import { PLAN, rectToWorld, TAPE_WIDTH, type FloorRect } from '../spec/field';
import {
  BLOCK_COUNT,
  CONE_COUNT,
  PIECE_START_GAP,
  pieceHeight,
  pieceRadius,
  type PieceKind,
} from '../spec/pieces';
import type { PieceStart } from './types';

/** Tape runs along both sides and the bumper; the fourth side is the wall. */
function insideTape(): FloorRect {
  const { minX, maxX, minZ, maxZ } = rectToWorld(PLAN.nursery);
  return { minX: minX + TAPE_WIDTH, maxX: maxX - TAPE_WIDTH, minZ: minZ + TAPE_WIDTH, maxZ };
}

const TRIES_PER_PIECE = 200;

/** Blocks lie flat and cones stand upright, with a small gap between all of them. */
export function fillNursery(random: Random): PieceStart[] {
  for (;;) {
    const pieces = tryToFill(random);
    if (pieces) return pieces;
  }
}

function tryToFill(random: Random): PieceStart[] | null {
  const kinds: PieceKind[] = [
    ...Array.from({ length: BLOCK_COUNT }, () => 'block' as const),
    ...Array.from({ length: CONE_COUNT }, () => 'cone' as const),
  ];
  const area = insideTape();
  const placed: PieceStart[] = [];
  for (const kind of kinds) {
    const position = freePosition(kind, area, placed, random);
    if (!position) return null;
    placed.push({ kind, position, rotation: fromHeading(random() * 2 * Math.PI) });
  }
  return placed;
}

function freePosition(
  kind: PieceKind,
  area: FloorRect,
  placed: readonly PieceStart[],
  random: Random,
): Vec3 | null {
  const radius = pieceRadius(kind);
  const between = (min: number, max: number): number =>
    min + radius + random() * (max - min - 2 * radius);
  for (let i = 0; i < TRIES_PER_PIECE; i++) {
    const x = between(area.minX, area.maxX);
    const z = between(area.minZ, area.maxZ);
    const free = placed.every(
      (other) =>
        Math.hypot(other.position[0] - x, other.position[2] - z) >=
        radius + pieceRadius(other.kind) + PIECE_START_GAP,
    );
    if (free) return [x, pieceHeight(kind) / 2, z];
  }
  return null;
}
