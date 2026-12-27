/** Rocky Terrain: rubber cable ramps in a row with yellow lids. The outline is BUMPER_PROFILE. */
import { Mesh, type Texture } from 'three';
import { BUMPER, BUMPER_PROFILE, FIELD_SIZE } from '../../spec/field';
import type { Vec3 } from '../../shared/math';
import { LID_COLOR, RUBBER_COLOR } from '../shade/palette';
import { FLOOR_SHADE_SIZE, TREAD_SIZE } from '../shade/recipes';
import { Sculpt, type Finish } from '../shade/sculpt';
import { surfaceMaterial } from '../shade/surface';
import type { Steps } from '../steps';

const RUBBER: Finish = { color: RUBBER_COLOR, roughness: 1 };
const LID: Finish = { color: LID_COLOR, roughness: 0.8 };
const DARK: Finish = { color: 0x0b0b0c, roughness: 1 };

const SEAM = 0.0016;
/** Square pockets: middle along the segment as a share of its length, two in each ramp. */
const POCKETS = [0.21, 0.79];
const POCKET = { length: 0.052, from: 0.3, to: 0.86, depth: 0.022 };
/** Black hinge strips that bite into the lid on the far side. */
const HINGES = { count: 4, length: 0.12, depth: 0.0125 };

export function* buildBumper(tread: Texture, floorShade: Texture): Steps<Mesh> {
  const shape = new Sculpt();
  const left = -FIELD_SIZE / 2;
  const z0 = BUMPER.centerZ;
  // Texture coordinates follow the surface, so the tread keeps its size on the slopes.
  const uv = (x: number, along: number): readonly [number, number] => [
    x / TREAD_SIZE,
    along / TREAD_SIZE,
  ];

  /** One strip of the outline between two points, from x0 to x1. */
  const strip = (
    a: readonly [number, number],
    b: readonly [number, number],
    x0: number,
    x1: number,
    start = 0,
  ): void => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const normal = [0, b[0] - a[0], -(b[1] - a[1])] as const;
    const corner = (x: number, p: readonly [number, number], along: number): number =>
      shape.vertex(x, p[1], z0 + p[0], ...normal, ...uv(x, along));
    shape.quad(
      corner(x0, a, start),
      corner(x1, a, start),
      corner(x1, b, start + length),
      corner(x0, b, start + length),
    );
  };
  const between = (
    a: readonly [number, number],
    b: readonly [number, number],
    t: number,
  ): readonly [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  const profile = BUMPER_PROFILE;
  for (let from = left; from < -left - 0.001; from += BUMPER.segment) {
    yield;
    const x0 = from + (from === left ? 0 : SEAM / 2);
    const x1 = Math.min(from + BUMPER.segment - SEAM / 2, -left);
    const pockets = POCKETS.map((share) => from + share * BUMPER.segment).filter(
      (x) => x + POCKET.length / 2 < x1 - 0.03,
    );

    for (let i = 0; i + 1 < profile.length; i++) {
      const a = profile[i]!;
      const b = profile[i + 1]!;
      const isTop = a[1] === BUMPER.height && b[1] === BUMPER.height;
      const isRamp = a[1] !== b[1] && Math.max(a[1], b[1]) === BUMPER.height;
      shape.finish(RUBBER);
      if (isTop) {
        lid(a, b, x0, x1);
      } else if (!isRamp) {
        strip(a, b, x0, x1);
      } else {
        const rising = b[1] > a[1];
        const [t0, t1] = rising ? [POCKET.from, POCKET.to] : [1 - POCKET.to, 1 - POCKET.from];
        const low = between(a, b, t0);
        const high = between(a, b, t1);
        const slope = Math.hypot(b[0] - a[0], b[1] - a[1]);
        strip(a, low, x0, x1);
        strip(high, b, x0, x1, t1 * slope);
        let x = x0;
        for (const middle of pockets) {
          strip(low, high, x, middle - POCKET.length / 2, t0 * slope);
          pocket(low, high, middle);
          shape.finish(RUBBER);
          x = middle + POCKET.length / 2;
        }
        strip(low, high, x, x1, t0 * slope);
      }
    }
    // The thin dark gap to the next segment.
    if (x1 < -left) {
      shape.finish(DARK);
      for (let i = 0; i + 1 < profile.length; i++) {
        strip(profile[i]!, profile[i + 1]!, x1, x1 + SEAM);
      }
    }
  }

  // The cut ends, seen through the clear wall.
  shape.finish(RUBBER);
  for (const side of [-1, 1]) {
    const ids = profile.map(([z, y]) =>
      shape.vertex(side * -left, y, z0 + z, side, 0, 0, ...uv(z, y)),
    );
    for (let i = 1; i + 1 < ids.length; i++) shape.triangle(ids[0]!, ids[i]!, ids[i + 1]!);
  }

  /** The yellow lid lies flush in the flat top; hinge strips interrupt its far edge. */
  function lid(
    a: readonly [number, number],
    b: readonly [number, number],
    x0: number,
    x1: number,
  ): void {
    const edge = HINGES.depth / (b[0] - a[0]);
    const split = between(a, b, edge);
    shape.finish(LID);
    strip(split, b, x0, x1, HINGES.depth);
    const gap = BUMPER.segment / HINGES.count;
    let x = x0;
    for (let i = 0; i < HINGES.count; i++) {
      const start = x0 + gap * (i + 0.5) - HINGES.length / 2;
      const end = Math.min(start + HINGES.length, x1);
      if (start >= x1) break;
      shape.finish(LID);
      strip(a, split, x, start);
      shape.finish(RUBBER);
      strip(a, split, start, end);
      x = end;
    }
    shape.finish(LID);
    if (x < x1) strip(a, split, x, x1);
    // A shadow line where the lid meets the rubber.
    shape.finish(DARK);
    const line = (at: number, width: number): void => {
      shape.sheet(
        [x0, BUMPER.height + 0.0002, z0 + at + width],
        [x1 - x0, 0, 0],
        [0, 0, -width],
        ([px, , pz]) => uv(px, pz),
      );
    };
    line(b[0] - 0.0012, 0.0012);
  }

  function pocket(
    low: readonly [number, number],
    high: readonly [number, number],
    middle: number,
  ): void {
    const [xa, xb] = [middle - POCKET.length / 2, middle + POCKET.length / 2];
    const floor = Math.max(0.004, Math.min(low[1], high[1]) - POCKET.depth * 0.6);
    const p = (x: number, at: readonly [number, number], y = at[1]): Vec3 => [x, y, z0 + at[0]];
    const mid = z0 + (low[0] + high[0]) / 2;
    const wall = (corners: readonly Vec3[], normal: Vec3): void => {
      const [a, b, c, d] = corners.map(([x, y, z]) =>
        shape.vertex(x, y, z, ...normal, ...uv(x + y, z)),
      );
      shape.quad(a!, b!, c!, d!);
    };
    shape.finish(DARK);
    wall([p(xa, low, floor), p(xb, low, floor), p(xb, high, floor), p(xa, high, floor)], [0, 1, 0]);
    shape.finish({ color: 0x1c1d1e, roughness: 1 });
    wall([p(xa, low), p(xa, high), p(xa, high, floor), p(xa, low, floor)], [1, 0, 0]);
    wall([p(xb, low), p(xb, high), p(xb, high, floor), p(xb, low, floor)], [-1, 0, 0]);
    for (const at of [low, high]) {
      wall(
        [p(xa, at), p(xb, at), p(xb, at, floor), p(xa, at, floor)],
        [0, 0, Math.sign(mid - (z0 + at[0]))],
      );
    }
  }

  const mesh = new Mesh(
    shape.build(),
    surfaceMaterial(
      { vertexColors: true, roughness: 0.86 },
      {
        perVertex: true,
        relief: tread,
        floorShade,
        floorShadeSize: FLOOR_SHADE_SIZE,
        sunOnly: true,
      },
    ),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.renderOrder = 3;
  return mesh;
}
