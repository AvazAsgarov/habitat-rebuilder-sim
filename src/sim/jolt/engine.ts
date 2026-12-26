/**
 * Starts the Jolt engine and keeps its manual memory handling in one place. Settings and their
 * reasons: docs/design/physics-notes.md.
 */
import Jolt from 'jolt-physics/wasm';
import { scale, type Quat, type Transform, type Vec3 } from '../../shared/math';
import { GRAVITY } from '../../spec/units';
import { SimBody, type BodySpec } from './body';

export type JoltModule = Awaited<ReturnType<typeof Jolt>>;

const VELOCITY_ITERATIONS = 20;
/**
 * For foam between parts of a robot, which weigh twenty times as much. With fewer rounds the solver
 * stops a little early in every step, and a load creeps through the claw by a millimetre per second.
 */
export const EXACT = 80;
/**
 * For a hand at something hard, where light parts have to stop the whole robot behind them. With 80
 * rounds the push came some steps late: it was still there when the robot already went back, and Tree
 * Lifter left the bumper faster than it had come. The engine allows no more than 255.
 */
export const VERY_EXACT = 255;
const POSITION_ITERATIONS = 4;
/** Jolt's defaults are made for metre-sized objects; these fit a 25 mm block. */
const PENETRATION_SLOP = 0.0005;
const SPECULATIVE_DISTANCE = 0.005;
const MANIFOLD_TOLERANCE = 0.0005;
/** Slower impacts do not bounce, so that stacks come to rest. */
const BOUNCE_FROM_SPEED = 0.2;
const MAX_SPIN = 300;

/**
 * Who collides with whom: a robot never with itself, fixed things never with each other. The ground
 * is the mat and the bumper; the tread of an omni wheel touches nothing else.
 */
export const LAYER = { ground: 0, fixed: 1, piece: 2, blue: 3, red: 4, tread: 5 } as const;
export type Layer = (typeof LAYER)[keyof typeof LAYER];
const LAYER_COUNT = 6;
const COLLIDING: readonly (readonly [Layer, Layer])[] = [
  [LAYER.ground, LAYER.piece],
  [LAYER.ground, LAYER.blue],
  [LAYER.ground, LAYER.red],
  [LAYER.ground, LAYER.tread],
  [LAYER.fixed, LAYER.piece],
  [LAYER.fixed, LAYER.blue],
  [LAYER.fixed, LAYER.red],
  [LAYER.piece, LAYER.piece],
  [LAYER.piece, LAYER.blue],
  [LAYER.piece, LAYER.red],
  [LAYER.blue, LAYER.red],
];

const modules = new Map<string, Promise<JoltModule>>();

/** Loads the engine once per page; a failed download can be tried again. */
export function loadJolt(wasmUrl?: string): Promise<JoltModule> {
  const key = wasmUrl ?? '';
  let loading = modules.get(key);
  if (!loading) {
    loading = Jolt(wasmUrl ? { locateFile: () => wasmUrl } : {});
    modules.set(key, loading);
    loading.catch(() => modules.delete(key));
  }
  return loading;
}

/** Hands out a few engine objects in turn, because each `new` would have to be freed by hand. */
class Ring<T> {
  private next = 0;
  constructor(private readonly items: readonly T[]) {}

  take(): T {
    this.next = (this.next + 1) % this.items.length;
    return this.items[this.next]!;
  }

  get all(): readonly T[] {
    return this.items;
  }
}
const RING_SIZE = 8;
const ring = <T>(make: () => T): Ring<T> => new Ring(Array.from({ length: RING_SIZE }, make));

export class Engine {
  readonly system: Jolt.PhysicsSystem;
  readonly bodies: SimBody[] = [];
  private readonly core: Jolt.JoltInterface;
  private readonly bodyInterface: Jolt.BodyInterface;
  private readonly vectors: Ring<Jolt.Vec3>;
  private readonly points: Ring<Jolt.RVec3>;
  private readonly rotations: Ring<Jolt.Quat>;

  constructor(readonly jolt: JoltModule) {
    this.vectors = ring(() => new jolt.Vec3(0, 0, 0));
    this.points = ring(() => new jolt.RVec3(0, 0, 0));
    this.rotations = ring(() => new jolt.Quat(0, 0, 0, 1));
    this.core = createCore(jolt);
    this.system = this.core.GetPhysicsSystem();
    this.bodyInterface = this.system.GetBodyInterface();
    this.system.SetGravity(this.vector([0, -GRAVITY, 0]));
    const settings = this.system.GetPhysicsSettings();
    settings.mNumVelocitySteps = VELOCITY_ITERATIONS;
    settings.mNumPositionSteps = POSITION_ITERATIONS;
    settings.mPenetrationSlop = PENETRATION_SLOP;
    settings.mSpeculativeContactDistance = SPECULATIVE_DISTANCE;
    settings.mManifoldTolerance = MANIFOLD_TOLERANCE;
    settings.mMinVelocityForRestitution = BOUNCE_FROM_SPEED;
    // Sleeping bodies report no contacts, and the referee needs those all the time.
    settings.mAllowSleeping = false;
    this.system.SetPhysicsSettings(settings);
  }

  /** The returned object is only valid for the next few calls. */
  vector([x, y, z]: Vec3): Jolt.Vec3 {
    const vector = this.vectors.take();
    vector.Set(x, y, z);
    return vector;
  }

  point([x, y, z]: Vec3): Jolt.RVec3 {
    const point = this.points.take();
    point.Set(x, y, z);
    return point;
  }

  rotation([x, y, z, w]: Quat): Jolt.Quat {
    const rotation = this.rotations.take();
    rotation.Set(x, y, z, w);
    return rotation;
  }

  /** Builds a body and frees the shape settings it was given. */
  add(spec: BodySpec): SimBody {
    const { jolt } = this;
    const result = spec.shape.Create();
    if (result.HasError()) throw new Error(`${spec.ref}: ${result.GetError().c_str()}`);
    const moves = spec.mass !== undefined;
    const settings = new jolt.BodyCreationSettings(
      result.Get(),
      this.point(spec.position ?? [0, 0, 0]),
      this.rotation(spec.rotation ?? [0, 0, 0, 1]),
      moves ? jolt.EMotionType_Dynamic : jolt.EMotionType_Static,
      spec.layer,
    );
    settings.mRestitution = spec.restitution ?? 0;
    settings.mLinearDamping = 0;
    settings.mAngularDamping = 0;
    settings.mMaxAngularVelocity = spec.maxSpin ?? MAX_SPIN;
    if (spec.maxSpeed !== undefined) settings.mMaxLinearVelocity = spec.maxSpeed;
    settings.mAllowSleeping = false;
    // Merged contacts would hide which of several materials is touched.
    settings.mUseManifoldReduction = typeof spec.surface !== 'function';
    if (spec.mass !== undefined) {
      settings.mOverrideMassProperties = jolt.EOverrideMassProperties_CalculateInertia;
      settings.mMassPropertiesOverride.mMass = spec.mass;
      if (spec.rotor) this.addRotor(settings, spec.rotor);
    }
    const native = this.bodyInterface.CreateBody(settings);
    this.bodyInterface.AddBody(
      native.GetID(),
      moves ? jolt.EActivation_Activate : jolt.EActivation_DontActivate,
    );
    jolt.destroy(settings);
    jolt.destroy(spec.shape);
    const body = new SimBody(this.bodies.length, native, spec);
    this.bodies.push(body);
    return body;
  }

  /** Only turning about the z axis gets heavier. In the other directions it would shake the robot. */
  private addRotor(settings: Jolt.BodyCreationSettings, rotor: number): void {
    const whole = settings.GetMassProperties();
    const axle = whole.mInertia.GetColumn3(2);
    axle.SetZ(axle.GetZ() + rotor);
    whole.mInertia.SetColumn3(2, axle);
    settings.mMassPropertiesOverride = whole;
    settings.mOverrideMassProperties = this.jolt.EOverrideMassProperties_MassAndInertiaProvided;
  }

  /** Puts a body somewhere else, at rest. */
  place(body: SimBody, { position, rotation }: Transform): void {
    const none = this.vector([0, 0, 0]);
    this.bodyInterface.SetPositionRotationAndVelocity(
      body.native.GetID(),
      this.point(position),
      this.rotation(rotation),
      none,
      none,
    );
    body.readSpeeds();
  }

  /** Shifts a body without changing its motion. */
  move(body: SimBody, position: Vec3): void {
    this.bodyInterface.SetPosition(
      body.native.GetID(),
      this.point(position),
      this.jolt.EActivation_DontActivate,
    );
  }

  /**
   * Looks for this body's contacts anew in the next step. The engine keeps those of bodies that
   * hardly move, which keeps stacks quiet. On something round, though, a kept contact turns along
   * and pushes: a parked robot would creep at 12 mm/s, and a cone would slide out of a turning claw
   * by 1.5 mm/s.
   */
  refreshContacts(body: SimBody): void {
    this.bodyInterface.InvalidateContactCache(body.native.GetID());
  }

  /** Solves everything connected with this body in at least so many rounds. 0 is as usual again. */
  solveIn(body: SimBody, rounds: number): void {
    body.native.GetMotionProperties().SetNumVelocityStepsOverride(rounds);
  }

  /** Lets a body count as heavier than it is, in everything it touches. Gravity may pull less. */
  countAs(body: SimBody, mass: number, gravity: number): void {
    const motion = body.native.GetMotionProperties();
    // Always from the engine's first numbers, so that its own mass comes back to the last digit.
    const share = body.mass / mass;
    motion.SetInverseMass(body.inverseMass * share);
    motion.SetInverseInertia(
      this.vector(scale(body.inverseInertia, share)),
      motion.GetInertiaRotation(),
    );
    motion.SetGravityFactor(gravity);
  }

  step(dt: number): void {
    this.core.Step(dt, 1);
    this.readSpeeds();
  }

  readSpeeds(): void {
    for (const body of this.bodies) body.readSpeeds();
  }

  dispose(): void {
    const { jolt } = this;
    jolt.destroy(this.core);
    for (const { all } of [this.vectors, this.points, this.rotations]) {
      for (const item of all) jolt.destroy(item);
    }
    forgetWrappers(jolt);
  }
}

/**
 * For every address that the engine ever told, its JavaScript side keeps an object, also when nothing
 * is there any more. That was about 470 for each match. If another world still needs one, it is made
 * again. Only what is written in JavaScript has to stay: the engine finds it that way.
 */
function forgetWrappers(jolt: JoltModule): void {
  const { getCache } = jolt as unknown as {
    getCache(of: unknown): Record<string, object> | undefined;
  };
  for (const [name, one] of Object.entries(jolt)) {
    if (typeof one !== 'function' || name.endsWith('JS')) continue;
    const kept = getCache(one);
    for (const address in kept) delete kept[address];
  }
}

function createCore(jolt: JoltModule): Jolt.JoltInterface {
  const pairs = new jolt.ObjectLayerPairFilterTable(LAYER_COUNT);
  for (const [a, b] of COLLIDING) pairs.EnableCollision(a, b);
  const still = new jolt.BroadPhaseLayer(0);
  const moving = new jolt.BroadPhaseLayer(1);
  const phases = new jolt.BroadPhaseLayerInterfaceTable(LAYER_COUNT, 2);
  for (const layer of Object.values(LAYER)) {
    phases.MapObjectToBroadPhaseLayer(layer, layer <= LAYER.fixed ? still : moving);
  }
  const settings = new jolt.JoltSettings();
  settings.mMaxBodies = 256;
  settings.mMaxBodyPairs = 4096;
  settings.mMaxContactConstraints = 4096;
  settings.mObjectLayerPairFilter = pairs;
  settings.mBroadPhaseLayerInterface = phases;
  settings.mObjectVsBroadPhaseLayerFilter = new jolt.ObjectVsBroadPhaseLayerFilterTable(
    phases,
    2,
    pairs,
    LAYER_COUNT,
  );
  // The interface takes over the three filters and frees them.
  const core = new jolt.JoltInterface(settings);
  jolt.destroy(settings);
  jolt.destroy(still);
  jolt.destroy(moving);
  return core;
}
