/**
 * Foam gives way where a robot presses on it. A contact in the engine is as hard as stone, so this
 * lets the robot reach into the piece instead: after every step it compares how hard they pushed each
 * other with what the foam can carry, and allows a little more depth where that was too much. Numbers
 * and sources: docs/design/physics-notes.md.
 */
import { add, clamp, conjugate, dot, rotate, scale, sub, type Vec3 } from '../../shared/math';
import { FOAM } from '../../spec/materials';
import { CONE, type PieceKind } from '../../spec/pieces';
import type { SimBody } from './body';
import type { Push } from './pushes';

/** Both in metres and as seen from the piece: the way in which its surface is pushed in. */
export interface Dent {
  readonly now: Vec3;
  /** What stays of it when nothing presses any more. */
  readonly kept: Vec3;
}

const ZERO: Vec3 = [0, 0, 0];
const NO_DENT: Dent = { now: ZERO, kept: ZERO };
/** Width of the touched strip, m: a wheel is 25 mm wide, and the edge of a cone is round. */
const STRIP = 0.02;
/** On a flat side a wheel dents the foam by about half a millimetre with 25 N. */
const FLAT = 50_000;
/** Nowhere can more than the weight of a whole robot (N) press for longer than a hit. */
const MOST_FORCE = 60;
const DEEPEST = 0.012;
/** What the foam cannot carry sets this much in motion, kg: one robot. */
const PRESSING_MASS = 6;
/** Foam springs back within about this many seconds. */
const SPRINGS_BACK = 0.05;
/** The side of a cone leans inwards by this angle. */
const CONE_SLOPE = Math.atan((CONE.radius - CONE.tipRadius) / CONE.height);

export class Dents {
  private readonly dents = new Map<SimBody, Dent>();

  constructor(private readonly kinds: ReadonlyMap<SimBody, PieceKind>) {
    for (const piece of kinds.keys()) this.dents.set(piece, NO_DENT);
  }

  has(body: SimBody): boolean {
    return (this.dents.get(body) ?? NO_DENT) !== NO_DENT;
  }

  of(piece: SimBody): Dent {
    return this.dents.get(piece)!;
  }

  /** How far a robot may reach into a piece in this world direction. */
  depth(piece: SimBody, into: Vec3): number {
    const dent = this.dents.get(piece)!;
    return dent === NO_DENT ? 0 : depthAlong(dent.now, rotate(conjugate(piece.rotation), into));
  }

  /** Lets every piece give way to the pushes of the last step, and springs the others back. */
  yield(pushes: readonly Push[], dt: number): void {
    const loaded = new Set<SimBody>();
    for (const { first: piece, direction, impulse } of pushes) {
      if (impulse <= 0) continue;
      loaded.add(piece);
      const way = rotate(conjugate(piece.rotation), scale(direction, -1));
      const stiffness = this.stiffness(piece, way);
      const depth = depthAlong(this.of(piece).now, way);
      const tooMuch = impulse / dt - stiffness * depth;
      if (tooMuch <= 0) continue;
      const deeper = depth + (tooMuch * dt * dt) / PRESSING_MASS;
      this.press(piece, way, Math.min(deeper, DEEPEST, MOST_FORCE / stiffness));
    }
    for (const [piece, dent] of this.dents) {
      if (dent === NO_DENT || loaded.has(piece)) continue;
      const { now, kept } = dent;
      this.dents.set(piece, { now: add(now, scale(sub(kept, now), dt / SPRINGS_BACK)), kept });
    }
  }

  save(): ReadonlyMap<SimBody, Dent> {
    return new Map(this.dents);
  }

  load(saved: ReadonlyMap<SimBody, Dent>): void {
    for (const [piece, dent] of saved) this.dents.set(piece, dent);
  }

  private press(piece: SimBody, way: Vec3, depth: number): void {
    const { now, kept } = this.of(piece);
    const stays = FOAM[this.kinds.get(piece)!].keeps * depth;
    this.dents.set(piece, {
      now: pushedIn(now, way, depth),
      kept: stays > depthAlong(kept, way) ? pushedIn(kept, way, stays) : kept,
    });
  }

  /**
   * Force per metre of depth. An edge is a wedge between two faces: the closer the pressing surface
   * lies to one of them, the more foam it meets at once.
   */
  private stiffness(piece: SimBody, [, along]: Vec3): number {
    const kind = this.kinds.get(piece)!;
    const { strength } = FOAM[kind];
    // How far above the middle the touched spot looks, as an angle, when the piece stands upright.
    const upwards = Math.asin(clamp(-along, -1, 1));
    if (kind === 'cone' && upwards > CONE_SLOPE) return strength * 2 * Math.PI * CONE.tipRadius;
    const toSide = kind === 'cone' ? CONE_SLOPE - upwards : Math.abs(upwards);
    const toEnd = kind === 'cone' ? Math.PI / 2 + upwards : Math.PI / 2 - Math.abs(upwards);
    return Math.min(FLAT, strength * STRIP * (1 / Math.tan(toSide) + 1 / Math.tan(toEnd)));
  }
}

const depthAlong = (dent: Vec3, way: Vec3): number => Math.max(0, dot(dent, way));

/** The same dent, but exactly this deep in one direction. */
const pushedIn = (dent: Vec3, way: Vec3, depth: number): Vec3 =>
  add(dent, scale(way, depth - dot(dent, way)));
