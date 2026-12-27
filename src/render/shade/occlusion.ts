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

/** Edge of a cell, and how far a ray goes, for parts of a robot. */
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

/** Cells that take about as long to fill as the rays of one vertex. */
const CELLS_PER_VERTEX = 20;

/** Cells of space, 1 where a solid fills them. */
interface Grid {
  readonly cell: number;
  readonly min: Vector3;
  readonly size: readonly [nx: number, ny: number, nz: number];
  readonly cells: Uint8Array;
}

function boundsOf({ half, toPart }: Solid): Box3 {
  const box = new Box3();
  const corner = new Vector3();
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).multiply(half);
    box.expandByPoint(corner.applyMatrix4(toPart));
  }
  return box;
}

function emptyGrid(solids: readonly Solid[], cell: number): Grid {
  const bounds = new Box3();
  for (const solid of solids) bounds.union(boundsOf(solid));
  bounds.expandByScalar(cell * 3);
  const { x, y, z } = bounds.getSize(new Vector3()).divideScalar(cell).ceil();
  return { cell, min: bounds.min, size: [x, y, z], cells: new Uint8Array(x * y * z) };
}

/** Marks the cells of one solid and says how many had to be looked at. */
function fill({ cell, min, size: [nx, ny], cells }: Grid, solid: Solid): number {
  const { half, toLocal } = solid;
  const box = boundsOf(solid);
  const from = box.min.sub(min).divideScalar(cell).floor();
  const to = box.max.sub(min).divideScalar(cell).ceil();
  const point = new Vector3();
  const margin = cell * 0.3;
  for (let z = from.z; z < to.z; z++) {
    for (let y = from.y; y < to.y; y++) {
      for (let x = from.x; x < to.x; x++) {
        point
          .set(x + 0.5, y + 0.5, z + 0.5)
          .multiplyScalar(cell)
          .add(min);
        point.applyMatrix4(toLocal);
        if (
          Math.abs(point.x) < half.x + margin &&
          Math.abs(point.y) < half.y + margin &&
          Math.abs(point.z) < half.z + margin
        ) {
          cells[x + nx * (y + ny * z)] = 1;
        }
      }
    }
  }
  return (to.x - from.x) * (to.y - from.y) * (to.z - from.z);
}

export class OcclusionBake {
  /** Share of the light that arrives at each vertex. */
  readonly light: Float32Array;
  private grid: Grid | null = null;
  private filled = 0;
  private next = 0;

  constructor(
    private readonly positions: ArrayLike<number>,
    private readonly normals: ArrayLike<number>,
    private readonly solids: readonly Solid[],
    /** Height of the floor in the frame of the vertices, or null for parts that fly around. */
    private readonly floor: number | null = null,
    /** So many times larger than a robot part: cells and rays grow with it. */
    private readonly grain = 1,
  ) {
    this.light = new Float32Array(positions.length / 3).fill(1);
  }

  /** Works out this many vertices more, or fills cells for as long. True when all are done. */
  work(vertices: number): boolean {
    const { light, solids } = this;
    if (solids.length === 0) return true;
    this.grid ??= emptyGrid(solids, CELL * this.grain);
    let left = vertices;
    while (this.filled < solids.length) {
      if (left <= 0) return false;
      left -= fill(this.grid, solids[this.filled++]!) / CELLS_PER_VERTEX;
    }
    const end = Math.min(light.length, this.next + Math.max(0, Math.ceil(left)));
    this.march(this.grid, this.next, end);
    this.next = end;
    return end === light.length;
  }

  private march(grid: Grid, from: number, to: number): void {
    const { cell, min, cells } = grid;
    const [nx, ny, nz] = grid.size;
    const { positions, normals, light, floor } = this;
    const normal = new Vector3();
    const side = new Vector3();
    const other = new Vector3();
    const steps = Math.floor(REACH / (CELL * PACE));
    // Without a floor every comparison with NaN is false.
    const ground = floor === null ? NaN : (floor - min.y) / cell;
    for (let i = from; i < to; i++) {
      const at = i * 3;
      normal.fromArray(normals, at);
      side.set(Math.abs(normal.y) < 0.9 ? 0 : 1, Math.abs(normal.y) < 0.9 ? 1 : 0, 0);
      side.cross(normal).normalize();
      other.crossVectors(normal, side);
      // Start outside the vertex's own cell, or every surface would shade itself. In grid units.
      const x0 = (positions[at]! - min.x) / cell + normal.x * 1.6;
      const y0 = (positions[at + 1]! - min.y) / cell + normal.y * 1.6;
      const z0 = (positions[at + 2]! - min.z) / cell + normal.z * 1.6;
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
