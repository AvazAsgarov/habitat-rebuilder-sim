/**
 * Ambient occlusion baked once per vertex: corners and gaps get less light from the hall than open
 * faces. The solids are written into a coarse grid of cells and short rays march through it. This
 * takes longer than one picture may take, so it can be done in portions.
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
/** Length of one step along a ray, in cells. */
const PACE = 1.5;
/** The floor also blocks light, but it is bright itself. */
const FLOOR_BLOCKS = 0.55;

/** Evenly spread directions over a hemisphere, more of them near its pole (cosine weighted). */
const HEMISPHERE = new Float64Array(
  Array.from({ length: RAYS }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / RAYS);
    const angle = i * 2.399963;
    return [r * Math.cos(angle), Math.sqrt(1 - r * r), r * Math.sin(angle)];
  }).flat(),
);

/** Cells of the grid that a solid fills. */
interface Grid {
  readonly min: Vector3;
  readonly size: readonly [nx: number, ny: number, nz: number];
  readonly cells: Uint8Array;
}

function fillGrid(solids: readonly Solid[]): Grid {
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
  return { min, size: [nx, ny, nz], cells };
}

export class OcclusionBake {
  /** Share of the light that arrives at each vertex. */
  readonly light: Float32Array;
  private grid: Grid | null = null;
  private next = 0;

  constructor(
    private readonly positions: ArrayLike<number>,
    private readonly normals: ArrayLike<number>,
    private readonly solids: readonly Solid[],
    /** Height of the floor in the frame of the vertices, or null for parts that fly around. */
    private readonly floor: number | null = null,
  ) {
    this.light = new Float32Array(positions.length / 3).fill(1);
  }

  /** Works out this many vertices more. True when all are done. */
  work(vertices: number): boolean {
    const { light, solids } = this;
    if (solids.length > 0) {
      this.grid ??= fillGrid(solids);
      const end = Math.min(light.length, this.next + vertices);
      this.march(this.grid, this.next, end);
      this.next = end;
      if (end < light.length) return false;
    }
    return true;
  }

  private march({ min, size: [nx, ny, nz], cells }: Grid, from: number, to: number): void {
    const { positions, normals, light, floor } = this;
    const normal = new Vector3();
    const side = new Vector3();
    const other = new Vector3();
    const steps = Math.floor(REACH / (CELL * PACE));
    // Without a floor every comparison with NaN is false.
    const ground = floor === null ? NaN : (floor - min.y) / CELL;
    for (let i = from; i < to; i++) {
      const at = i * 3;
      normal.fromArray(normals, at);
      side.set(Math.abs(normal.y) < 0.9 ? 0 : 1, Math.abs(normal.y) < 0.9 ? 1 : 0, 0);
      side.cross(normal).normalize();
      other.crossVectors(normal, side);
      // Start outside the vertex's own cell, or every surface would shade itself. In grid units.
      const x0 = (positions[at]! - min.x) / CELL + normal.x * 1.6;
      const y0 = (positions[at + 1]! - min.y) / CELL + normal.y * 1.6;
      const z0 = (positions[at + 2]! - min.z) / CELL + normal.z * 1.6;
      let blocked = 0;
      for (let ray = 0; ray < HEMISPHERE.length; ray += 3) {
        const a = HEMISPHERE[ray]! * PACE;
        const b = HEMISPHERE[ray + 1]! * PACE;
        const c = HEMISPHERE[ray + 2]! * PACE;
        const dx = side.x * a + normal.x * b + other.x * c;
        const dy = side.y * a + normal.y * b + other.y * c;
        const dz = side.z * a + normal.z * b + other.z * c;
        let last = steps;
        let dark = 0;
        if (dy < 0) {
          const hit = (ground - y0) / dy;
          if (hit < steps) {
            last = Math.max(0, hit);
            dark = FLOOR_BLOCKS * (1 - last / steps);
          }
        }
        let x = x0;
        let y = y0;
        let z = z0;
        for (let s = 1; s <= last; s++) {
          x += dx;
          y += dy;
          z += dz;
          // The grid is a box: a ray that has left it never comes back.
          if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break;
          if (cells[(x | 0) + nx * ((y | 0) + ny * (z | 0))]) {
            dark = 1 - (s / steps) * 0.7;
            break;
          }
        }
        blocked += dark;
      }
      light[i] = 1 - blocked / RAYS;
    }
  }
}
