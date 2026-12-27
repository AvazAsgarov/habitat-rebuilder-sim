/** The light that reaches a place in the hall. Walls, furniture and people carry it as their colour. */
import { clamp, normalize, type Vec3 } from '../../shared/math';
import { HALL, RISE, TURN, WINDOWS } from './windows';

/** Daylight that reaches a point: a base level plus each window as a small bright area. */
export function daylight(
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
): number {
  let sum = 0.52 + 0.1 * ny;
  for (const { corner, along, width, height, normal } of WINDOWS) {
    const dx = corner[0] + along[0] * width * 0.5 - x;
    const dy = corner[1] + height * 0.5 - y;
    const dz = corner[2] + along[2] * width * 0.5 - z;
    const r2 = dx * dx + dy * dy + dz * dz + 1.5;
    const r = Math.sqrt(r2);
    const here = (dx * nx + dy * ny + dz * nz) / r;
    const there = -(dx * normal[0] + dy * normal[1] + dz * normal[2]) / r;
    if (here > 0 && there > 0) sum += (2.6 * width * height * here * there) / (Math.PI * r2);
  }
  return sum;
}

/** From a place in the hall to the low sun. The same beams lie on the floor. */
const TO_SUN = normalize([-1, RISE, TURN]);

/** The share of the low sun that comes through a window and falls on this side of a thing. */
export function sunlight([x, y, z]: Vec3, normal: Vec3): number {
  const facing = normal[0] * TO_SUN[0] + normal[1] * TO_SUN[1] + normal[2] * TO_SUN[2];
  if (facing <= 0) return 0;
  const away = x - HALL.minX;
  const [high, side] = [y + away * RISE, z + away * TURN];
  const soft = 0.05 + 0.0045 * away;
  let inside = -1;
  for (const { corner, width, height, normal: into } of WINDOWS) {
    if (into[0] !== 1) continue;
    const [low, right] = [corner[1], corner[2]];
    inside = Math.max(
      inside,
      Math.min(right - side, side - right + width, high - low, low + height - high),
    );
  }
  return facing * clamp((inside + soft) / (2 * soft), 0, 1);
}
