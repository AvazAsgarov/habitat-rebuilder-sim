/** Two hands that hold a robot at both sides while its team puts it somewhere else. */
import { Group, Matrix4, Mesh, Vector3, type MeshStandardMaterial } from 'three';
import { REACH_SECONDS, type Rescue, type Rescues } from '../modes/rescues';
import type { RobotDefinition } from '../robots/types';
import { clamp, rotate, type Transform, type Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import { TEAMS, type Team } from '../spec/field';
import type { FrameBlender } from './frames';
import type { RobotModel } from './robots/model';
import { TEAM_COLOR } from './shade/palette';
import { Sculpt, type Finish } from './shade/sculpt';

const GLOVE: Finish = { color: 0xdcd8cc, roughness: 0.92 };
const SIDES = [1, -1] as const;

/** The chains stand out so far beside the frame, in metres. */
const BESIDE = 0.018;
/** The forearm leans away from the robot by this angle, in radians. */
const LEAN = 0.42;
const WRIST: Vec3 = [0, 0.042, 0.02];
const FOREARM = 0.3;
/** Out of this point the hand comes, and into it it goes again. */
const ELBOW: Vec3 = [0, WRIST[1] + FOREARM * Math.cos(LEAN), WRIST[2] + FOREARM * Math.sin(LEAN)];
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
function drawHand(team: Team): Sculpt {
  const s = new Sculpt().finish(GLOVE);
  s.box([0.084, 0.076, 0.028], [0, 0.004, 0.016], 0.009);
  for (const x of [-0.032, -0.0107, 0.0107, 0.032]) {
    const finger: Vec3[] = [
      [x, -0.02, 0.018],
      [x, -0.044, 0.015],
      [x, -0.056, -0.002],
      [x, -0.054, -0.034],
    ];
    s.cable(finger, 0.0102, 10, 8);
  }
  s.cable(
    [
      [-0.03, 0.01, 0.02],
      [-0.046, 0.026, 0.004],
      [-0.044, 0.024, -0.022],
      [-0.034, 0.014, -0.05],
    ],
    0.0115,
    10,
    8,
  );
  return s.within(WRIST, [Math.sin(LEAN / 2), 0, 0, Math.cos(LEAN / 2)], () => {
    const cuff = [
      [0, -0.03],
      [0.026, -0.024],
      [0.031, 0],
      [0.041, 0.052],
      [0.038, 0.056],
    ] as const;
    s.lathe(cuff, 20, 1.2).finish({ color: TEAM_COLOR[team], roughness: 0.85 });
    const sleeve = [
      [0.034, 0.05],
      [0.047, 0.05],
      [0.048, 0.064],
      [0.045, 0.068],
      [0.052, 0.17],
      [0.054, 0.25],
      [0.046, 0.285],
      [0.026, FOREARM - 0.003],
      [0, FOREARM],
    ] as const;
    s.lathe(sleeve, 24, 0.7);
  });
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

export class Hands {
  readonly group = new Group();
  private readonly pairs: Readonly<Record<Team, readonly Mesh[]>>;

  constructor(material: MeshStandardMaterial) {
    const pairOf = (team: Team): Mesh[] => {
      const shape = drawHand(team).build();
      return SIDES.map(() => {
        const mesh = new Mesh(shape, material);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = mesh.visible = false;
        return mesh;
      });
    };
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
      for (const mesh of pair) mesh.visible = hold > 0;
      if (hold === 0) continue;
      const { robot } = robots[i]!;
      gripsOf(robot, robots[i]!.frameIn(shown.robot(i))).forEach((grip, k) =>
        put(pair[k]!, grip, hold),
      );
    }
    return hasChanged;
  }

  dispose(): void {
    for (const team of TEAMS) this.pairs[team][0]!.geometry.dispose();
  }
}

type Grip = ReturnType<typeof gripsOf>[number];

/** The other hand is a mirror image, so that both thumbs point the same way. */
function put(mesh: Mesh, { side, at, out }: Grip, hold: number): void {
  along.crossVectors(UP, out).multiplyScalar(side);
  mesh.matrix.makeBasis(along, UP, out);
  mesh.matrix.setPosition(...at);
  // It grows out of the elbow, which stays where it is.
  mesh.matrix.multiply(toElbow.makeTranslation(...ELBOW));
  mesh.matrix.scale(size.setScalar(hold));
  mesh.matrix.multiply(toElbow.makeTranslation(-ELBOW[0], -ELBOW[1], -ELBOW[2]));
  mesh.matrixWorldNeedsUpdate = true;
}

const UP = new Vector3(0, 1, 0);
const along = new Vector3();
const size = new Vector3();
const toElbow = new Matrix4();
