/**
 * Ambient occlusion baked once per vertex: corners and gaps get less light from the hall than open
 * faces. The solids are written into a coarse grid of cells and short rays march through it.
 */
import { Box3, Matrix4, Vector3 } from 'three';

/** A box in its own frame: centre at the origin, `half` along each axis. */
export interface Solid {
  readonly toLocal: Matrix4;
  readonly toPart: Matrix4;
  readonly half: Vector3;
}

const CELL = 0.004;
const REACH = 0.09;
const RAYS = 16;
/** The floor also blocks light, but it is bright itself. */
const FLOOR_BLOCKS = 0.55;

/** Evenly spread directions over a hemisphere, more of them near its pole (cosine weighted). */
const HEMISPHERE = Array.from({ length: RAYS }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / RAYS);
  const angle = i * 2.399963;
  return [r * Math.cos(angle), Math.sqrt(1 - r * r), r * Math.sin(angle)] as const;
});

export function bakeOcclusion(
  positions: ArrayLike<number>,
  normals: ArrayLike<number>,
  solids: readonly Solid[],
  /** Height of the floor in the frame of the vertices, or null for parts that fly around. */
  floor: number | null = null,
): Float32Array {
  const count = positions.length / 3;
  const result = new Float32Array(count).fill(1);
  if (solids.length === 0) return result;

  const bounds = new Box3();
  const corner = new Vector3();
  const boxes = solids.map((solid) => {
    const box = new Box3();
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).multiply(solid.half);
      box.expandByPoint(corner.applyMatrix4(solid.toPart));
    }
    bounds.union(box);
    return box;
  });
  bounds.expandByScalar(CELL * 3);
  const { min } = bounds;
  const size = bounds.getSize(new Vector3()).divideScalar(CELL).ceil();
  const [nx, ny, nz] = [size.x, size.y, size.z];
  const cells = new Uint8Array(nx * ny * nz);
  const point = new Vector3();
  const margin = CELL * 0.5;
  solids.forEach((solid, index) => {
    const box = boxes[index]!;
    const from = box.min.clone().sub(min).divideScalar(CELL).floor();
    const to = box.max.clone().sub(min).divideScalar(CELL).ceil();
    for (let z = from.z; z < to.z; z++) {
      for (let y = from.y; y < to.y; y++) {
        for (let x = from.x; x < to.x; x++) {
          point
            .set(x + 0.5, y + 0.5, z + 0.5)
            .multiplyScalar(CELL)
            .add(min);
          point.applyMatrix4(solid.toLocal);
          if (
            Math.abs(point.x) < solid.half.x + margin * 0.6 &&
            Math.abs(point.y) < solid.half.y + margin * 0.6 &&
            Math.abs(point.z) < solid.half.z + margin * 0.6
          ) {
            cells[x + nx * (y + ny * z)] = 1;
          }
        }
      }
    }
  });

  const normal = new Vector3();
  const side = new Vector3();
  const other = new Vector3();
  const pace = CELL * 1.5;
  const steps = Math.floor(REACH / pace);
  for (let i = 0; i < count; i++) {
    normal.fromArray(normals, i * 3);
    side.set(Math.abs(normal.y) < 0.9 ? 0 : 1, Math.abs(normal.y) < 0.9 ? 1 : 0, 0);
    side.cross(normal).normalize();
    other.crossVectors(normal, side);
    // Start outside the vertex's own cell, or every surface would shade itself. In grid units.
    const x0 = (positions[i * 3]! - min.x) / CELL + normal.x * 1.6;
    const y0 = (positions[i * 3 + 1]! - min.y) / CELL + normal.y * 1.6;
    const z0 = (positions[i * 3 + 2]! - min.z) / CELL + normal.z * 1.6;
    let blocked = 0;
    for (const [a, b, c] of HEMISPHERE) {
      const dx = (side.x * a + normal.x * b + other.x * c) * 1.5;
      const dy = (side.y * a + normal.y * b + other.y * c) * 1.5;
      const dz = (side.z * a + normal.z * b + other.z * c) * 1.5;
      let last = steps;
      let ground = 0;
      if (floor !== null && dy < 0) {
        const hit = ((floor - min.y) / CELL - y0) / dy;
        if (hit < steps) {
          last = Math.max(0, hit);
          ground = FLOOR_BLOCKS * (1 - last / steps);
        }
      }
      let [x, y, z] = [x0, y0, z0];
      for (let s = 1; s <= last; s++) {
        x += dx;
        y += dy;
        z += dz;
        // The grid is a box: a ray that has left it never comes back.
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break;
        if (cells[(x | 0) + nx * ((y | 0) + ny * (z | 0))]) {
          ground = 1 - (s / steps) * 0.7;
          break;
        }
      }
      blocked += ground;
    }
    result[i] = 1 - blocked / RAYS;
  }
  return result;
}
