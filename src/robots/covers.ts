/** Rough shapes for what is mounted on a part: motors, servos, gears, chains and rails. */
import { fromAxisAngle, type Vec3 } from '../shared/math';
import type { Collider } from './types';

/** A box between two corners. */
export const cover = (from: Vec3, to: Vec3): Collider => ({
  shape: {
    type: 'box',
    size: [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), Math.abs(to[2] - from[2])],
  },
  at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
  material: 'plastic',
});

/** The 125-tooth gear of an arm or a lift, on the part's own origin. */
export const largeGear = (z: number): Collider => ({
  shape: { type: 'cylinder', radius: 0.051, length: 0.009 },
  at: [0, 0, z],
  rotation: fromAxisAngle([1, 0, 0], Math.PI / 2),
  material: 'plastic',
});
