/** Everything that a camera close to the ground must not go into: robots, containers, pieces. */
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { add, length, scale, sub, type Vec3 } from '../../shared/math';
import type { SceneFrame } from '../../sim/types';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE } from '../../spec/field';
import { pieceHeight, pieceRadius, type PieceKind } from '../../spec/pieces';
import { liftOver } from '../cameras';
import { Outline } from '../outline';

/** Metres between the camera and a thing: from closer by the picture would cut it open. */
export const AIR = 0.07;
/** The camera goes round an obstacle in steps of this length, in metres: far less than a robot. */
const STEP = 0.03;
/** And no faster than this, in metres a second, however fast the hand is. */
const DETOUR = 3;
const MOST_STEPS = 12;

const boxAround = (from: Vec3, to: Vec3): Outline => {
  const outline = new Outline(AIR);
  for (const x of [from[0], to[0]]) {
    for (const y of [from[1], to[1]]) for (const z of [from[2], to[2]]) outline.add([x, y, z]);
  }
  return outline;
};

const FIXED: readonly Outline[] = [
  ...CONTAINER_SPOTS.map(({ position: [x, , z] }) =>
    boxAround(
      [x - CONTAINER.topLength / 2, 0, z - CONTAINER.topWidth / 2],
      [x + CONTAINER.topLength / 2, CONTAINER.height, z + CONTAINER.topWidth / 2],
    ),
  ),
  boxAround(
    [-FIELD_SIZE / 2, 0, BUMPER.centerZ - BUMPER.flatTop / 2],
    [FIELD_SIZE / 2, BUMPER.height, BUMPER.centerZ + BUMPER.flatTop / 2],
  ),
];

/** One drawn thing of a robot, that moves with a part or a wheel. */
export interface Limb {
  readonly box: Box3;
  /** The place of what it moves with in an entry of SceneFrame.robots. */
  readonly on: number;
}

/** The skins of one picture. Each arm has its own, so that the camera can look under it. */
export function skinsOf(
  scene: SceneFrame,
  kinds: readonly PieceKind[],
  robots: readonly { readonly robot: RobotDefinition; readonly limbs: readonly Limb[] }[],
): Skins {
  const moving = kinds.map((kind, i) => {
    const outline = new Outline(AIR);
    outline.addBox(PIECE_BOXES[kind], frameAt(scene.pieces, i));
    return outline;
  });
  robots.forEach(({ robot, limbs }, r) => {
    const arms = new Map<number, Outline>();
    for (const { box, on } of limbs) {
      const arm = robot.parts[on]?.role === 'mechanism' ? on : CHASSIS;
      const outline = arms.get(arm) ?? new Outline(AIR);
      arms.set(arm, outline);
      outline.addBox(box, frameAt(scene.robots[r]!, on));
    }
    moving.push(...arms.values());
  });
  return new Skins(moving);
}

/** Everything of a robot that no joint moves, and its wheels. */
const CHASSIS = -1;

const boxOf = (kind: PieceKind): Box3 => {
  const [r, h] = [pieceRadius(kind), pieceHeight(kind) / 2];
  return new Box3(new Vector3(-r, -h, -r), new Vector3(r, h, r));
};
const PIECE_BOXES = { block: boxOf('block'), cone: boxOf('cone') } as const;

const place = new Vector3();
const turn = new Quaternion();
const frame = new Matrix4();
const ONE = new Vector3(1, 1, 1);

const frameAt = (values: Float32Array, i: number): Matrix4 =>
  frame.compose(place.fromArray(values, i * 7), turn.fromArray(values, i * 7 + 3), ONE);

export class Skins {
  /** @param moving Robots and pieces, as they are in the picture now. */
  constructor(private readonly moving: readonly Outline[] = []) {}

  /** The point itself, or a place near it where a camera has room. */
  outside(point: Vec3): Vec3 {
    let at = point;
    // Out of one thing may be into the next, and the floor is below all of them.
    for (let round = 0; round < 4; round++) {
      const before = at;
      for (const skin of this.all) at = skin.outside(at);
      at = liftOver([...at]);
      if (length(sub(at, before)) < 1e-6) break;
    }
    return at;
  }

  isFree(point: Vec3): boolean {
    return length(sub(this.outside(point), point)) < 1e-4;
  }

  /** The way from one free place towards another point, round whatever stands between them. */
  walk(from: Vec3, to: Vec3, seconds: number): Vec3 {
    const way = sub(to, from);
    const far = length(way);
    if (far < 1e-9 || (this.isFree(to) && !this.isBetween(from, scale(way, 1 / far), far))) {
      return this.outside(to);
    }
    const steps = Math.min(MOST_STEPS, Math.max(1, Math.ceil((DETOUR * seconds) / STEP)));
    let at = this.outside(from);
    for (let i = 0; i < steps; i++) {
      const rest = sub(to, at);
      const left = length(rest);
      if (left < 1e-6) break;
      at = this.outside(add(at, scale(rest, Math.min(1, STEP / left))));
    }
    return at;
  }

  private isBetween(from: Vec3, way: Vec3, far: number): boolean {
    return this.all.some((skin) => skin.isInWay(from, way, far));
  }

  private get all(): readonly Outline[] {
    return [...this.moving, ...FIXED];
  }
}
