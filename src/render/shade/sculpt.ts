/**
 * Builds one mesh out of many simple solids. Colour, roughness, metalness and baked occlusion are
 * stored per vertex, so a whole robot part needs a single material and a single draw call.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Matrix3,
  Matrix4,
  Quaternion,
  ShapeUtils,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Quat, Vec3 } from '../../shared/math';
import { shadeLater } from './later';
import { OcclusionBake, type Solid } from './occlusion';

export interface Finish {
  readonly color: number;
  readonly roughness: number;
  readonly metalness?: number;
  /** Brighter than white, for windows and lamps of the unlit hall. */
  readonly glow?: number;
}

export type Axis = 'x' | 'y' | 'z';
export type Outline = readonly (readonly [number, number])[];

export interface PrismOptions {
  readonly holes?: readonly Outline[];
  /** Rounds the shading of the sides. */
  readonly smooth?: boolean;
  /** Rings along the length, so that long parts can carry shading. */
  readonly divisions?: number;
  /** False keeps it out of the occlusion bake. */
  readonly solid?: boolean;
  /** Extra darkness of grooves, by outline point. */
  readonly dim?: (x: number, y: number) => number;
}

const ORIGIN: Vec3 = [0, 0, 0];
const ONE = new Vector3(1, 1, 1);

/** Turns the y axis into the wanted one. */
const TURN: Record<Axis, Quat> = {
  x: [0, 0, -Math.SQRT1_2, Math.SQRT1_2],
  y: [0, 0, 0, 1],
  z: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
};

export class Sculpt {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly surfaces: number[] = [];
  private readonly indices: number[] = [];
  private readonly solids: Solid[] = [];
  private matrix = new Matrix4();
  private normalMatrix = new Matrix3();
  private readonly color = new Color(1, 1, 1);
  private roughness = 0.5;
  private metalness = 0;
  private dim = 1;

  finish(finish: Finish): this {
    this.color.set(finish.color).multiplyScalar(finish.glow ?? 1);
    this.roughness = finish.roughness;
    this.metalness = finish.metalness ?? 0;
    return this;
  }

  /** Sets a colour that may be brighter than white. */
  tint(color: Color): this {
    this.color.copy(color);
    return this;
  }

  /** Draws inside a moved and turned frame. */
  within(at: Vec3, rotation: Quat | null, draw: () => void): this {
    const before = this.matrix;
    this.matrix = before
      .clone()
      .multiply(
        new Matrix4().compose(
          new Vector3(...at),
          rotation ? new Quaternion(...rotation) : new Quaternion(),
          ONE,
        ),
      );
    this.normalMatrix.setFromMatrix4(this.matrix);
    draw();
    this.matrix = before;
    this.normalMatrix.setFromMatrix4(before);
    return this;
  }

  /** Adds a corner and returns its number. */
  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u = 0,
    v = 0,
  ): number {
    const p = scratch.set(x, y, z).applyMatrix4(this.matrix);
    this.positions.push(p.x, p.y, p.z);
    const n = scratch.set(nx, ny, nz).applyMatrix3(this.normalMatrix).normalize();
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    this.colors.push(this.color.r, this.color.g, this.color.b);
    this.surfaces.push(this.roughness, this.metalness, this.dim);
    return this.positions.length / 3 - 1;
  }

  /** Adds a triangle; its front is the side its normals point to. */
  triangle(a: number, b: number, c: number): this {
    const p = this.positions;
    const n = this.normals;
    const at = (i: number, k: number): number => p[i * 3 + k]!;
    const ux = at(b, 0) - at(a, 0);
    const uy = at(b, 1) - at(a, 1);
    const uz = at(b, 2) - at(a, 2);
    const vx = at(c, 0) - at(a, 0);
    const vy = at(c, 1) - at(a, 1);
    const vz = at(c, 2) - at(a, 2);
    const sum = (k: number): number => n[a * 3 + k]! + n[b * 3 + k]! + n[c * 3 + k]!;
    const facing =
      (uy * vz - uz * vy) * sum(0) + (uz * vx - ux * vz) * sum(1) + (ux * vy - uy * vx) * sum(2);
    if (facing >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
    return this;
  }

  /** Corners in order around the edge. */
  quad(a: number, b: number, c: number, d: number): this {
    return this.triangle(a, b, c).triangle(a, c, d);
  }

  /** A flat rectangle from its corner and two edges. */
  sheet(corner: Vec3, u: Vec3, v: Vec3, uv?: (point: Vec3) => readonly [number, number]): this {
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const add = (s: number, t: number): number => {
      const p: Vec3 = [
        corner[0] + u[0] * s + v[0] * t,
        corner[1] + u[1] * s + v[1] * t,
        corner[2] + u[2] * s + v[2] * t,
      ];
      const [a, b] = uv ? uv(p) : [s, t];
      return this.vertex(...p, n[0]!, n[1]!, n[2]!, a, b);
    };
    return this.quad(add(0, 0), add(1, 0), add(1, 1), add(0, 1));
  }

  /** A plain box for small parts in large numbers. */
  brick(size: Vec3, at: Vec3 = ORIGIN): this {
    for (let axis = 0; axis < 3; axis++) {
      const [b, d] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const side of [-1, 1]) {
        const ids = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([s, t]) => {
          const p = [0, 0, 0];
          p[axis] = at[axis]! + (side * size[axis]!) / 2;
          p[b] = at[b]! + (s! * size[b]!) / 2;
          p[d] = at[d]! + (t! * size[d]!) / 2;
          const n = [0, 1, 2].map((k) => (k === axis ? side : 0));
          return this.vertex(p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!);
        });
        this.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
      }
    }
    return this;
  }

  /** A box whose edges are broken by a small chamfer that catches the light. */
  box(size: Vec3, at: Vec3 = ORIGIN, chamfer = 0.0008): this {
    const half = [size[0] / 2, size[1] / 2, size[2] / 2] as const;
    const c = Math.min(chamfer, ...half);
    const ids: number[][] = [];
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1] as const;
      ids.push(
        [0, 1, 2].map((axis) => {
          const p = [0, 1, 2].map((k) => at[k]! + s[k]! * (half[k]! - (k === axis ? 0 : c)));
          const n = [0, 1, 2].map((k) => (k === axis ? s[k]! : 0));
          return this.vertex(p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!);
        }),
      );
    }
    const id = (corner: number, axis: number): number => ids[corner]![axis]!;
    for (let axis = 0; axis < 3; axis++) {
      const b = 1 << ((axis + 1) % 3);
      const d = 1 << ((axis + 2) % 3);
      for (const base of [0, 1 << axis]) {
        this.quad(id(base, axis), id(base | b, axis), id(base | b | d, axis), id(base | d, axis));
      }
      // The four edges that run along this axis.
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const base of [0, b, d, b | d]) {
        const end = base | (1 << axis);
        this.quad(id(base, p), id(end, p), id(end, q), id(base, q));
      }
    }
    for (let i = 0; i < 8; i++) this.triangle(id(i, 0), id(i, 1), id(i, 2));
    return this.solid(size, at);
  }

  cylinder(
    radius: number,
    length: number,
    at: Vec3 = ORIGIN,
    axis: Axis = 'y',
    segments = 20,
    chamfer = 0.0006,
  ): this {
    const c = Math.min(chamfer, radius, length / 2);
    const h = length / 2;
    return this.within(at, TURN[axis], () => {
      this.lathe(
        [
          [0, -h],
          [radius - c, -h],
          [radius, -h + c],
          [radius, h - c],
          [radius - c, h],
          [0, h],
        ],
        segments,
        0.9,
      );
      this.solid([radius * 1.8, length, radius * 1.8]);
    });
  }

  /**
   * Turns a profile of (radius, height) points about the y axis. Edges sharper than `crease`
   * (radians) stay sharp. The profile runs so that the outside is on its right.
   */
  lathe(profile: Outline, segments: number, crease = 0.6, solid: Vec3 | null = null): this {
    const normals = profile.slice(1).map((point, i) => {
      const [r0, y0] = profile[i]!;
      const length = Math.hypot(point[0] - r0, point[1] - y0) || 1;
      return [(point[1] - y0) / length, -(point[0] - r0) / length] as const;
    });
    let distance = 0;
    for (let i = 0; i + 1 < profile.length; i++) {
      const own = normals[i]!;
      const step = Math.hypot(
        profile[i + 1]![0] - profile[i]![0],
        profile[i + 1]![1] - profile[i]![1],
      );
      const blend = (other: readonly [number, number] | undefined): readonly [number, number] => {
        if (!other || Math.acos(Math.min(1, own[0] * other[0] + own[1] * other[1])) > crease) {
          return own;
        }
        return [own[0] + other[0], own[1] + other[1]];
      };
      const ends = [blend(normals[i - 1]), blend(normals[i + 1])];
      const rings = [0, 1].map((end) => {
        const [r, y] = profile[i + end]!;
        const [nr, ny] = ends[end]!;
        return Array.from({ length: segments + 1 }, (_, k) => {
          const angle = (k / segments) * 2 * Math.PI;
          const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
          return this.vertex(
            r * cos,
            y,
            r * sin,
            nr * cos,
            ny,
            nr * sin,
            k / segments,
            distance + end * step,
          );
        });
      });
      distance += step;
      for (let k = 0; k < segments; k++) {
        const [a, b] = [rings[0]!, rings[1]!];
        if (profile[i]![0] > 0) this.triangle(a[k]!, a[k + 1]!, b[k + 1]!);
        if (profile[i + 1]![0] > 0) this.triangle(a[k]!, b[k + 1]!, b[k]!);
      }
    }
    return solid ? this.solid(solid) : this;
  }

  /** Pushes a flat outline along z, centred. */
  prism(outline: Outline, length: number, options: PrismOptions = {}): this {
    const { holes = [], smooth = false, divisions = 1, solid = true, dim } = options;
    const h = length / 2;
    const all = [outline, ...holes];
    for (const line of all) {
      // Outward is to the right of a counter-clockwise outline and to the left inside a hole.
      const area = ShapeUtils.area(line.map(([x, y]) => new Vector2(x, y)));
      const flip = (area > 0 ? 1 : -1) * (line === outline ? 1 : -1);
      const count = line.length;
      const normalOf = (i: number): readonly [number, number] => {
        const [ax, ay] = line[(i + count) % count]!;
        const [bx, by] = line[(i + 1) % count]!;
        const l = Math.hypot(bx - ax, by - ay) || 1;
        return [(flip * (by - ay)) / l, (-flip * (bx - ax)) / l];
      };
      for (let i = 0; i < count; i++) {
        const own = normalOf(i);
        const [before, after] = smooth ? [normalOf(i - 1), normalOf(i + 1)] : [own, own];
        const [ax, ay] = line[i]!;
        const [bx, by] = line[(i + 1) % count]!;
        let last: readonly [number, number] | null = null;
        for (let d = 0; d <= divisions; d++) {
          const z = -h + (d / divisions) * length;
          this.dim = dim?.(ax, ay) ?? 1;
          const a = this.vertex(ax, ay, z, own[0] + before[0], own[1] + before[1], 0);
          this.dim = dim?.(bx, by) ?? 1;
          const b = this.vertex(bx, by, z, own[0] + after[0], own[1] + after[1], 0);
          const next = [a, b] as const;
          if (last) this.quad(last[0], last[1], next[1], next[0]);
          last = next;
        }
      }
    }
    this.dim = 1;
    this.face(outline, [-h, h], holes);
    if (!solid) return this;
    const xs = outline.map(([x]) => x);
    const ys = outline.map(([, y]) => y);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    return this.solid([x1 - x0, y1 - y0, length], [(x0 + x1) / 2, (y0 + y1) / 2, 0]);
  }

  /** Flat faces with this outline at some heights along z. Each looks away from the middle. */
  face(outline: Outline, heights: readonly number[], holes: readonly Outline[] = []): this {
    const [contour, ...inner] = [outline, ...holes].map((line) =>
      line.map(([x, y]) => new Vector2(x, y)),
    );
    const triangles = ShapeUtils.triangulateShape(contour!, inner);
    const points = [outline, ...holes].flat();
    for (const z of heights) {
      const ids = points.map(([x, y]) => this.vertex(x, y, z, 0, 0, Math.sign(z)));
      for (const [a, b, c] of triangles) this.triangle(ids[a!]!, ids[b!]!, ids[c!]!);
    }
    return this;
  }

  /** A cable or hose through the given points. */
  cable(points: readonly Vec3[], radius: number, steps = points.length * 4, sides = 6): this {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const tube = new TubeGeometry(curve, steps, radius, sides);
    this.append(tube);
    tube.dispose();
    return this;
  }

  append(geometry: BufferGeometry): this {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const first = this.positions.length / 3;
    for (let i = 0; i < position.count; i++) {
      this.vertex(
        position.getX(i),
        position.getY(i),
        position.getZ(i),
        normal.getX(i),
        normal.getY(i),
        normal.getZ(i),
      );
    }
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    const at = (i: number): number => first + (index ? index.getX(i) : i);
    for (let i = 0; i < count; i += 3) this.triangle(at(i), at(i + 1), at(i + 2));
    return this;
  }

  /** Something that keeps light away without being drawn itself. */
  solid(size: Vec3, at: Vec3 = ORIGIN): this {
    const toPart = this.matrix.clone().multiply(new Matrix4().makeTranslation(...at));
    this.solids.push({
      toPart,
      toLocal: toPart.clone().invert(),
      half: new Vector3(size[0] / 2, size[1] / 2, size[2] / 2),
    });
    return this;
  }

  /**
   * `occlusion` asks for soft shade in the corners, which `shadeMore` then works out. `floor` is the
   * height of the ground for parts that stay close to it. `grain` is 1 for parts of a robot, and more
   * for larger things: their shade is coarser and reaches farther.
   */
  build(options: { occlusion?: boolean; floor?: number; grain?: number } = {}): BufferGeometry {
    const count = this.positions.length / 3;
    const geometry = new BufferGeometry();
    const set = (name: string, data: Float32Array, size: number): void => {
      geometry.setAttribute(name, new BufferAttribute(data, size));
    };
    set('position', new Float32Array(this.positions), 3);
    set('normal', new Float32Array(this.normals), 3);
    set('uv', new Float32Array(this.uvs), 2);
    set('color', new Float32Array(this.colors), 3);
    set('surface', new Float32Array(this.surfaces), 3);
    geometry.setIndex(
      new BufferAttribute(
        count > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices),
        1,
      ),
    );
    geometry.computeBoundingSphere();
    if (options.occlusion) {
      const { positions, normals, solids } = this;
      const { floor, grain } = options;
      shadeLater(geometry, new OcclusionBake(positions, normals, solids, floor, grain));
    }
    return geometry;
  }
}

const scratch = new Vector3();

/** Points of a circle, counter-clockwise. */
export const circle = (radius: number, segments: number, x = 0, y = 0): [number, number][] =>
  Array.from({ length: segments }, (_, i) => {
    const angle = (i / segments) * 2 * Math.PI;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });

/** A rectangle with rounded corners, counter-clockwise, centred. */
export function roundedRect(
  width: number,
  height: number,
  radius: number,
  segments = 4,
): [number, number][] {
  const r = Math.min(radius, width / 2, height / 2);
  const corners = [
    [width / 2 - r, height / 2 - r],
    [-width / 2 + r, height / 2 - r],
    [-width / 2 + r, -height / 2 + r],
    [width / 2 - r, -height / 2 + r],
  ] as const;
  return corners.flatMap(([cx, cy], quarter) =>
    Array.from({ length: segments + 1 }, (_, i): [number, number] => {
      const angle = ((quarter + i / segments) * Math.PI) / 2;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    }),
  );
}
