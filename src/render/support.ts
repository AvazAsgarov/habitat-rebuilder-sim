/** What lies below a point: used for the landing ring and for contact shadows. */
import { insideHalf } from './world/containers';
import { STRIDE } from '../sim/frame';
import { BUMPER_PROFILE, BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE } from '../spec/field';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';

/** A surface that a point may already have sunk into by this much still counts as below it. */
const TOLERANCE = 0.006;
/** Cosine of the largest tilt with which a block still counts as a flat step. */
const UPRIGHT = 0.95;

export function bumperHeight(z: number): number {
  const offset = Math.abs(z - BUMPER.centerZ);
  if (offset >= BUMPER.width / 2) return 0;
  for (let i = BUMPER_PROFILE.length - 1; i > 0; i--) {
    const [outer, low] = BUMPER_PROFILE[i]!;
    const [inner, high] = BUMPER_PROFILE[i - 1]!;
    if (outer === inner || offset < inner) continue;
    return high + ((offset - inner) / (outer - inner)) * (low - high);
  }
  return BUMPER.height;
}

/** How much the bumper rises per metre towards the drivers; 0 where it is flat or not there. */
export function bumperSlope(z: number): number {
  const step = 1e-4;
  const slope = (bumperHeight(z + step) - bumperHeight(z - step)) / (2 * step);
  // The upright step at the toe is not a slope.
  return Math.abs(slope) < 1 ? slope : 0;
}

/** Height of the fixed parts of the field at a point on the floor. */
export function fieldHeight(x: number, z: number): number {
  if (Math.abs(x) > FIELD_SIZE / 2 || Math.abs(z) > FIELD_SIZE / 2) return 0;
  for (const { position } of CONTAINER_SPOTS) {
    const dx = Math.abs(x - position[0]);
    const dz = Math.abs(z - position[2]);
    if (dx > CONTAINER.topLength / 2 || dz > CONTAINER.topWidth / 2) continue;
    const low = insideHalf(CONTAINER.floor);
    const high = insideHalf(CONTAINER.height);
    // How far up the sloped wall this point lies, 0 at the floor and 1 at the rim.
    const t = Math.max((dx - low.x) / (high.x - low.x), (dz - low.z) / (high.z - low.z), 0);
    return CONTAINER.floor + Math.min(1, t) * (CONTAINER.height - CONTAINER.floor);
  }
  return bumperHeight(z);
}

/** Height of the highest surface at (x, z) that is not above `below`. */
export function supportHeight(
  x: number,
  z: number,
  below: number,
  kinds: readonly PieceKind[],
  /** As in a SceneFrame. */
  poses: Float32Array,
  ignore = -1,
): number {
  let height = fieldHeight(x, z);
  for (let i = 0; i < kinds.length; i++) {
    if (i === ignore || kinds[i] !== 'block') continue;
    const o = i * STRIDE;
    const top = poses[o + 1]! + pieceHeight('block') / 2;
    if (top <= height || top > below + TOLERANCE) continue;
    const dx = poses[o]! - x;
    const dz = poses[o + 2]! - z;
    if (dx * dx + dz * dz > pieceRadius('block') ** 2) continue;
    const [qx, qz] = [poses[o + 3]!, poses[o + 5]!];
    if (Math.abs(1 - 2 * (qx * qx + qz * qz)) < UPRIGHT) continue;
    height = top;
  }
  return height;
}

/** The piece between the pads, or -1: the tool point lies inside its outline. */
export function heldPiece(
  tool: readonly [number, number, number],
  kinds: readonly PieceKind[],
  poses: Float32Array,
): number {
  for (let i = 0; i < kinds.length; i++) {
    const o = i * STRIDE;
    const half = pieceHeight(kinds[i]!) / 2;
    const dy = tool[1] + 0.006 - poses[o + 1]!;
    if (Math.abs(dy) > half) continue;
    const dx = poses[o]! - tool[0];
    const dz = poses[o + 2]! - tool[2];
    if (dx * dx + dz * dz < 0.02 * 0.02) return i;
  }
  return -1;
}
