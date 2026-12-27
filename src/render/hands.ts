/** Two hands that hold a robot at both sides while its team puts it somewhere else. */
import {
  BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import { REACH_SECONDS, type Rescue, type Rescues } from '../modes/rescues';
import type { RobotDefinition } from '../robots/types';
import { clamp, fromAxisAngle, rotate, type Transform, type Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import { TEAMS, type Team } from '../spec/field';
import type { FrameBlender } from './frames';
import type { RobotModel } from './robots/model';
import { TEAM_COLOR } from './shade/palette';
import { roundedRect, Sculpt, type Finish, type Outline } from './shade/sculpt';
import { surfaceMaterial } from './shade/surface';
import { allAtOnce, type Steps } from './steps';
import { SEE_THROUGH, setLit } from './spot/light';

const GLOVE: Finish = { color: 0xdcd8cc, roughness: 0.92 };
const SIDES = [1, -1] as const;

/** The chains stand out so far beside the frame, in metres. */
const BESIDE = 0.018;
/** Where the fingers begin: beside the edge of the deck. */
const KNUCKLES: Vec3 = [0, 0.004, 0.02];
/** Hand and forearm lean away from the robot by this angle, in radians. */
const LEAN = 0.5;
/** From the knuckles to the end of the sleeve. */
const LENGTH = 0.62;
/** An arm goes on to somebody whom we do not draw. So from here on it fades until nothing is left. */
const FADES_FROM = 0.3;
/** From so far away the hand comes along its arm, and there it goes again. */
const REACH = 0.3;
/**
 * Up along an arm. Both come from behind the field, by this share of their height: from the place of
 * the drivers one of them would otherwise be seen from its end, and look like a ball.
 */
const UP = new Vector3(0, 1, -0.35);
/** A robot on its side is held at its ends: one side is on the floor. */
const LYING = 0.7;

const ease = (t: number): number => t * t * (3 - 2 * t);
const reached = (seconds: number): number => ease(clamp(seconds / REACH_SECONDS, 0, 1));

/** From 0, no hand is there, to 1, the robot is held. */
export const holdOf = (rescue: Rescue | undefined): number =>
  rescue ? Math.min(reached(rescue.since), 1 - reached(rescue.over ?? 0)) : 0;

/**
 * The hand on one side. The robot is behind it, at negative z, and the edge of its deck is at 0. The
 * thumb lies on the deck, and the fingers go below the frame.
 */
function* drawHand(team: Team): Steps<Sculpt> {
  const s = new Sculpt().finish(GLOVE);
  for (const x of [-0.031, -0.0103, 0.0103, 0.031]) {
    const finger: Vec3[] = [
      [x, 0.016, 0.027],
      [x, -0.02, 0.022],
      [x, -0.047, 0.013],
      [x, -0.056, -0.008],
      [x, -0.053, -0.036],
    ];
    s.cable(finger, 0.0102, 12, 8);
    yield;
  }
  const thumb: Vec3[] = [
    [-0.03, 0.05, 0.046],
    [-0.047, 0.03, 0.018],
    [-0.045, 0.017, -0.008],
    [-0.036, 0.0125, -0.04],
  ];
  s.cable(thumb, 0.0108, 12, 8);
  const tip = new SphereGeometry(0.0108, 10, 8);
  s.within(thumb.at(-1)!, null, () => s.append(tip));
  tip.dispose();
  yield;
  return s.within(KNUCKLES, fromAxisAngle([1, 0, 0], LEAN), () => {
    s.within([0, 0.038, 0], fromAxisAngle([1, 0, 0], Math.PI / 2), () =>
      s.prism(roundedRect(0.082, 0.032, 0.015), 0.088, { smooth: true }),
    );
    s.lathe(CUFF, 20, 1.2).finish({ color: TEAM_COLOR[team], roughness: 0.85 });
    s.lathe(SLEEVE, 24, 0.7);
  });
}

/** Radius and distance from the knuckles, in metres. */
const CUFF: Outline = [
  [0, 0.06],
  [0.024, 0.066],
  [0.028, 0.09],
  [0.034, 0.128],
  [0.031, 0.131],
];
const SLEEVE: Outline = [
  [0.028, 0.124],
  [0.0365, 0.124],
  [0.0375, 0.137],
  [0.0345, 0.141],
  [0.038, 0.22],
  ...Array.from({ length: 13 }, (_, i): [number, number] => [
    0.04 + 0.0006 * i,
    FADES_FROM + ((LENGTH - FADES_FROM) * i) / 12,
  ]),
];

/** Gives each colour a fourth number: how much of the thing is there. */
function fadeOut(shape: BufferGeometry): BufferGeometry {
  const { position, color } = shape.attributes;
  const faded = new BufferAttribute(new Float32Array(position!.count * 4), 4);
  for (let i = 0; i < position!.count; i++) {
    const [y, z] = [position!.getY(i) - KNUCKLES[1], position!.getZ(i) - KNUCKLES[2]];
    const along = y * Math.cos(LEAN) + z * Math.sin(LEAN);
    const left = ease(clamp((LENGTH - along) / (LENGTH - FADES_FROM), 0, 1));
    faded.setXYZW(i, color!.getX(i), color!.getY(i), color!.getZ(i), left);
  }
  return shape.setAttribute('color', faded);
}

/** Where the two hands hold a robot, and which way each of them comes. */
function gripsOf(robot: RobotDefinition, base: Transform) {
  const deck = robot.parts[0]!.colliders[0]!;
  const [length, height, width] = deck.shape.type === 'box' ? deck.shape.size : [0.38, 0, 0.3];
  const isLying = Math.abs(rotate(base.rotation, [0, 0, 1])[1]) > LYING;
  return SIDES.map((side) => {
    const [x, y, z] = deck.at;
    const at: Vec3 = isLying
      ? [x + (side * length) / 2, y, z]
      : [x, y + height / 2, z + side * (width / 2 + BESIDE)];
    const [outX, , outZ] = rotate(base.rotation, isLying ? [side, 0, 0] : [0, 0, side]);
    return { side, at: apply(base, at), out: new Vector3(outX, 0, outZ).normalize() };
  });
}

const cloth = (): MeshStandardMaterial =>
  surfaceMaterial(
    { vertexColors: true, roughness: 1, metalness: 1, ...SEE_THROUGH },
    { perVertex: true },
  );

export function* drawHands(): Steps<Readonly<Record<Team, BufferGeometry>>> {
  const blue = yield* drawHand('blue');
  yield;
  const red = yield* drawHand('red');
  yield;
  return { blue: fadeOut(blue.build()), red: fadeOut(red.build()) };
}

export class Hands {
  readonly group = new Group();
  private readonly pairs: Readonly<Record<Team, readonly Mesh[]>>;
  /** Each team has its own: the hands of one may be coming while those of the other are there. */
  private readonly materials: Readonly<Record<Team, MeshStandardMaterial>> = {
    blue: cloth(),
    red: cloth(),
  };

  constructor(shapes = allAtOnce(drawHands())) {
    const pairOf = (team: Team): Mesh[] =>
      SIDES.map(() => {
        const mesh = new Mesh(shapes[team], this.materials[team]);
        setLit(mesh, null);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = mesh.visible = false;
        return mesh;
      });
    this.pairs = { blue: pairOf('blue'), red: pairOf('red') };
    this.group.add(...TEAMS.flatMap((team) => this.pairs[team]));
  }

  of(team: Team): readonly Mesh[] {
    return this.pairs[team];
  }

  /** Puts them where they belong in this picture. Returns false when nothing has changed. */
  update(
    robots: readonly RobotModel[],
    rescues: Rescues | undefined,
    shown: Pick<FrameBlender, 'robot'>,
  ): boolean {
    let hasChanged = false;
    for (const team of TEAMS) {
      const i = robots.findIndex((model) => model.team === team);
      const hold = i < 0 ? 0 : holdOf(rescues?.[team]);
      const pair = this.pairs[team];
      hasChanged ||= hold > 0 || pair[0]!.visible;
      this.materials[team].opacity = hold;
      for (const mesh of pair) {
        mesh.visible = hold > 0;
        // A shadow is there or not. Nothing in between.
        mesh.castShadow = hold > 0.5;
      }
      if (hold === 0) continue;
      const { robot } = robots[i]!;
      gripsOf(robot, robots[i]!.frameIn(shown.robot(i))).forEach((grip, k) =>
        put(pair[k]!, grip, hold),
      );
    }
    return hasChanged;
  }

  dispose(): void {
    for (const team of TEAMS) {
      this.pairs[team][0]!.geometry.dispose();
      this.materials[team].dispose();
    }
  }
}

type Grip = ReturnType<typeof gripsOf>[number];

/** The other hand is a mirror image, so that both thumbs point the same way. */
function put(mesh: Mesh, { side, at, out }: Grip, hold: number): void {
  along.set(out.z, 0, -out.x).multiplyScalar(side);
  mesh.matrix.makeBasis(along, UP, out);
  mesh.matrix.setPosition(...at);
  const away = (1 - hold) * REACH;
  mesh.matrix.multiply(back.makeTranslation(0, away * Math.cos(LEAN), away * Math.sin(LEAN)));
  mesh.matrixWorldNeedsUpdate = true;
}

const along = new Vector3();
const back = new Matrix4();
