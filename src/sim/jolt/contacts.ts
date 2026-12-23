/**
 * Listens to every contact of a step: sets its friction from the two materials, corrects the mass
 * ratio between foam and robot, and remembers which bodies really touch.
 */
import type Jolt from 'jolt-physics/wasm';
import { dot, sub, type Vec3 } from '../../shared/math';
import { frictionBetween, type Friction, type Material } from '../../spec/materials';
import { readVector, type SimBody } from './body';
import type { Engine } from './engine';

/** The engine also reports bodies that are only near each other; those further apart do not touch. */
const TOUCHING_GAP = 0.0002;
/** Surfaces that slide faster than this use the sliding friction, all others the static one. */
const SLIDING_SPEED = 0.02;
/** Contacts steeper than this count as pressing down. */
const PRESSING_DOWN = 0.7;
/** Room for this many bodies in the number that stands for a pair. */
const PAIR_BASE = 1024;

export class ContactWatcher {
  /** Pairs that touched at the start of the last step; read them with `pairs`. */
  private touching = new Set<number>();
  private readonly listener: Jolt.ContactListenerJS;
  private readonly byPointer = new Map<number, SimBody>();
  private readonly frictions = new Map<string, Friction>();

  constructor(private readonly engine: Engine) {
    const { jolt, system } = engine;
    for (const body of engine.bodies) this.byPointer.set(jolt.getPointer(body.native), body);
    const listener = new jolt.ContactListenerJS();
    const handle = (a: number, b: number, manifold: number, settings: number): void =>
      this.handle(
        this.byPointer.get(a)!,
        this.byPointer.get(b)!,
        jolt.wrapPointer(manifold, jolt.ContactManifold),
        jolt.wrapPointer(settings, jolt.ContactSettings),
      );
    listener.OnContactValidate = () => jolt.ValidateResult_AcceptAllContactsForThisBodyPair;
    listener.OnContactAdded = handle;
    listener.OnContactPersisted = handle;
    listener.OnContactRemoved = () => {};
    system.SetContactListener(listener);
    this.listener = listener;
  }

  /** Forgets the last step's contacts; call it right before the next step. */
  begin(): void {
    this.load(new Set());
  }

  save(): ReadonlySet<number> {
    return new Set(this.touching);
  }

  load(touching: ReadonlySet<number>): void {
    this.touching = new Set(touching);
    for (const body of this.engine.bodies) body.isTouched = false;
    for (const pair of this.pairs()) for (const body of pair) body.isTouched = true;
  }

  /** The touching bodies, each pair once. */
  pairs(): (readonly [SimBody, SimBody])[] {
    const { bodies } = this.engine;
    return Array.from(this.touching, (pair) => [
      bodies[Math.floor(pair / PAIR_BASE)]!,
      bodies[pair % PAIR_BASE]!,
    ]);
  }

  dispose(): void {
    this.engine.jolt.destroy(this.listener);
  }

  private handle(
    a: SimBody,
    b: SimBody,
    manifold: Jolt.ContactManifold,
    settings: Jolt.ContactSettings,
  ): void {
    if (touches(manifold)) {
      this.touching.add(Math.min(a.index, b.index) * PAIR_BASE + Math.max(a.index, b.index));
      a.isTouched = true;
      b.isTouched = true;
    }
    const friction = this.friction(
      materialAt(a, manifold.mSubShapeID1, manifold),
      materialAt(b, manifold.mSubShapeID2, manifold),
    );
    settings.mCombinedFriction = slides(a, b, manifold) ? friction.sliding : friction.static;
    if (a.pieceMassScale === 1 && b.pieceMassScale === 1) return;
    // The normal points from a to b.
    const upwards = manifold.mWorldSpaceNormal.GetY();
    if (scales(b, upwards)) {
      settings.mInvMassScale1 = b.pieceMassScale;
      settings.mInvInertiaScale1 = b.pieceMassScale;
    }
    if (scales(a, -upwards)) {
      settings.mInvMassScale2 = a.pieceMassScale;
      settings.mInvInertiaScale2 = a.pieceMassScale;
    }
  }

  private friction(a: Material, b: Material): Friction {
    const key = `${a}|${b}`;
    let friction = this.frictions.get(key);
    if (!friction) this.frictions.set(key, (friction = frictionBetween(a, b)));
    return friction;
  }
}

/**
 * The engine's own depth may be measured to edges it rounds off, up to a millimetre inside the
 * real ones, so what looks like a gap is measured again between the points on both surfaces.
 */
function touches(manifold: Jolt.ContactManifold): boolean {
  if (manifold.mPenetrationDepth > -TOUCHING_GAP) return true;
  const normal = readVector(manifold.mWorldSpaceNormal);
  for (let i = manifold.mRelativeContactPointsOn1.size() - 1; i >= 0; i--) {
    const on1 = readVector(manifold.GetWorldSpaceContactPointOn1(i));
    const on2 = readVector(manifold.GetWorldSpaceContactPointOn2(i));
    if (dot(sub(on2, on1), normal) < TOUCHING_GAP) return true;
  }
  return false;
}

/** `above` is 1 when the body lies on top of the other one, -1 when it is under it. */
const scales = (body: SimBody, above: number): boolean =>
  body.pieceMassScale !== 1 && (!body.scalesOnlyBelow || above > PRESSING_DOWN);

function materialAt(
  { surface }: SimBody,
  subShape: Jolt.SubShapeID,
  manifold: Jolt.ContactManifold,
): Material {
  if (typeof surface === 'string') return surface;
  return surface(subShape.GetValue(), manifold.GetWorldSpaceContactPointOn1(0).GetY());
}

function slides(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold): boolean {
  if (a.fastest + b.fastest < SLIDING_SPEED) return false;
  const point = readVector(manifold.GetWorldSpaceContactPointOn1(0));
  const speed: Vec3 = sub(a.velocityAt(point), b.velocityAt(point));
  const across = dot(speed, readVector(manifold.mWorldSpaceNormal));
  return dot(speed, speed) - across * across > SLIDING_SPEED * SLIDING_SPEED;
}
