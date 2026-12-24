/**
 * A loose skin round a robot and its load, to keep the camera out. It has no hollows, so a camera
 * that glides along it never jumps from one arm to the next.
 */
import { Vector3, type Box3, type Matrix4 } from 'three';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../shared/math';

const SIGNS = [-1, 0, 1] as const;
/** Flat sides that wrap round everything: 26 directions, like the sides, edges and corners of a cube. */
const SIDES: readonly Vec3[] = SIGNS.flatMap((x) =>
  SIGNS.flatMap((y) => SIGNS.map((z): Vec3 => [x, y, z])),
)
  .filter((side) => length(side) > 0)
  .map(normalize);

const corner = new Vector3();

export class Outline {
  /** How far the skin reaches in each direction. */
  private readonly reach = SIDES.map(() => -Infinity);

  /** @param air Metres between the robot and its skin. */
  constructor(private readonly air: number) {}

  clear(): void {
    this.reach.fill(-Infinity);
  }

  add(point: Vec3): void {
    SIDES.forEach((side, i) => {
      this.reach[i] = Math.max(this.reach[i]!, dot(side, point) + this.air);
    });
  }

  addBox({ min, max }: Box3, frame: Matrix4): void {
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
      this.add(corner.applyMatrix4(frame).toArray());
    }
  }

  contains(point: Vec3): boolean {
    return SIDES.every((side, i) => dot(side, point) < this.reach[i]!);
  }

  /**
   * How far it is from a point in this direction to the other side of the skin. 0 when the way does
   * not lead through it.
   */
  wayOut(from: Vec3, way: Vec3): number {
    let [enter, leave] = [-Infinity, Infinity];
    SIDES.forEach((side, i) => {
      const room = this.reach[i]! - dot(side, from);
      const speed = dot(side, way);
      if (speed > 1e-9) leave = Math.min(leave, room / speed);
      else if (speed < -1e-9) enter = Math.max(enter, room / speed);
      else if (room < 0) leave = -Infinity;
    });
    return leave > Math.max(enter, 0) ? leave : 0;
  }

  /** The point itself, or where the way to it from a point inside leaves the skin. */
  within(inside: Vec3, point: Vec3): Vec3 {
    const way = sub(point, inside);
    const far = length(way);
    if (far < 1e-9) return point;
    const most = this.wayOut(inside, scale(way, 1 / far));
    return most > 0 && most < far ? add(inside, scale(way, most / far)) : point;
  }
}
