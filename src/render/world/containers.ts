/** The eight planting containers: glossy tapered bins with round corners and a rolled rim. */
import { Color, InstancedMesh, Matrix4 } from 'three';
import { CONTAINER, CONTAINER_SPOTS } from '../../spec/field';
import { BIN_COLOR } from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import { surfaceMaterial } from '../shade/surface';

const CORNER_STEPS = 7;
/** Radius of the roll and of the bends at the bottom. */
const ROLL = CONTAINER.rim / 2;
const BEND = 0.007;

/** One horizontal outline of the bin: half sizes at a height, with its own shading. */
interface Ring {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly light: number;
}

/** Half sizes of the inside wall at a height above the mat. */
export function insideHalf(y: number): { x: number; z: number } {
  const t = y / CONTAINER.height;
  const lerp = (bottom: number, top: number): number => (bottom + (top - bottom) * t) / 2;
  return {
    x: lerp(CONTAINER.bottomLength, CONTAINER.topLength - 2 * CONTAINER.wall),
    z: lerp(CONTAINER.bottomWidth, CONTAINER.topWidth - 2 * CONTAINER.wall),
  };
}

export function buildContainers(): InstancedMesh {
  const { height, floor, wall, cornerRadius } = CONTAINER;
  const at = (y: number, grow: number, light: number): Ring => {
    const half = insideHalf(y);
    return { x: half.x + grow, z: half.z + grow, y, light };
  };

  // Up the outside, over the rolled rim, down the inside, across the floor.
  const rings: Ring[] = [];
  for (let i = 0; i <= 3; i++) {
    const angle = (i / 3) * (Math.PI / 2);
    const inset = BEND * (1 - Math.sin(angle));
    rings.push(at(BEND * (1 - Math.cos(angle)), wall - inset, 0.35 + 0.1 * i));
  }
  rings.push(at(0.035, wall, 0.8), at(0.08, wall, 0.95), at(height - 2 * ROLL - 0.001, wall, 0.7));
  const top = height - ROLL;
  const rim = insideHalf(height);
  for (let i = 0; i <= 8; i++) {
    const angle = -0.35 * Math.PI + (i / 8) * 1.35 * Math.PI;
    rings.push({
      x: rim.x + wall - ROLL + ROLL * Math.cos(angle),
      z: rim.z + wall - ROLL + ROLL * Math.cos(angle),
      y: top + ROLL * Math.sin(angle),
      light: 1,
    });
  }
  for (const [y, light] of [
    [height - 0.016, 0.95],
    [0.09, 0.82],
    [0.06, 0.66],
    [0.035, 0.52],
    [floor + BEND, 0.4],
  ] as const) {
    rings.push(at(y, 0, light));
  }
  for (let i = 1; i <= 3; i++) {
    const angle = (i / 3) * (Math.PI / 2);
    const ring = at(floor + BEND * (1 - Math.sin(angle)), 0, 0.38);
    const inset = BEND * (1 - Math.cos(angle));
    rings.push({ ...ring, x: ring.x - inset, z: ring.z - inset });
  }
  const inner = rings[rings.length - 1]!;
  rings.push({ ...inner, x: inner.x - 0.022, z: inner.z - 0.022, light: 0.5 });

  const outlines = rings.map(({ x, z, y }) =>
    roundedRect(2 * x, 2 * z, cornerRadius + (y / height) * 0.006, CORNER_STEPS).map(
      ([px, pz]) => [px, y, pz] as const,
    ),
  );
  const count = outlines[0]!.length;
  const shape = new Sculpt().finish({ color: 0xffffff, roughness: 1 });
  const ids = outlines.map((outline, r) =>
    outline.map(([x, y, z], i) => {
      const before = outlines[Math.max(0, r - 1)]![i]!;
      const after = outlines[Math.min(rings.length - 1, r + 1)]![i]!;
      const left = outline[(i + count - 1) % count]!;
      const right = outline[(i + 1) % count]!;
      const along = [after[0] - before[0], after[1] - before[1], after[2] - before[2]] as const;
      const around = [right[0] - left[0], 0, right[2] - left[2]] as const;
      return shape.vertex(
        x,
        y,
        z,
        along[1] * around[2],
        along[2] * around[0] - along[0] * around[2],
        -along[1] * around[0],
      );
    }),
  );
  for (let r = 0; r + 1 < ids.length; r++) {
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      shape.quad(ids[r]![i]!, ids[r]![next]!, ids[r + 1]![next]!, ids[r + 1]![i]!);
    }
  }
  const last = ids[ids.length - 1]!;
  const middle = shape.vertex(0, floor, 0, 0, 1, 0);
  for (let i = 0; i < count; i++) shape.triangle(middle, last[i]!, last[(i + 1) % count]!);

  const geometry = shape.build();
  const surface = geometry.getAttribute('surface');
  rings.forEach((ring, r) => {
    for (let i = 0; i < count; i++) surface.setZ(r * count + i, ring.light);
  });
  surface.setZ(rings.length * count, 0.62);

  const mesh = new InstancedMesh(
    geometry,
    surfaceMaterial({ vertexColors: true, roughness: 0.34 }, { perVertex: true }),
    CONTAINER_SPOTS.length,
  );
  CONTAINER_SPOTS.forEach(({ team, position }, i) => {
    mesh.setMatrixAt(i, new Matrix4().makeTranslation(...position));
    mesh.setColorAt(i, new Color(BIN_COLOR[team]));
  });
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // First of all solid things: the marks of a drill show faintly through the walls.
  mesh.renderOrder = -2;
  return mesh;
}
