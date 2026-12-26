/** People in the hall. All of them together are one mesh, and what they do is worked out here. */
import {
  Box3,
  Color,
  Matrix4,
  Mesh,
  Quaternion,
  Sphere,
  Vector3,
  type BufferGeometry,
  type ShaderMaterial,
} from 'three';
import { add, fromAxisAngle, rotate, scale, type Vec3 } from '../../../shared/math';
import { createRandom, type Random } from '../../../shared/random';
import { MAT_THICKNESS, type Team } from '../../../spec/field';
import { OcclusionBake, type Solid } from '../../shade/occlusion';
import { buildFigure, PAINT, type Figure, type Rod } from './figure';
import { Mind } from './mind';
import { CHEER, POSES, type PoseId } from './poses';
import { crowdMaterial, Lit, litColor, type CrowdUniforms } from './scenery';
import { POINTS, type Steps } from './steps';
import { BOTTOMS, GADGETS, HAIRS, MODELS, SHOES, SKINS, STAFF, TOPS } from './wardrobe';

const FLOOR = -MAT_THICKNESS;
/** Far under the floor, for a driver whose team does not play. */
const AWAY = -100;
/** The figures are made for somebody of this height. */
const TALL = 1.72;

export interface Person {
  /** On the floor, or on a step above it. */
  readonly at: Vec3;
  /** Which way they look: 0 is towards the drivers, a quarter turn to the right wall. */
  readonly facing: number;
  /** Which of the models they are. */
  readonly model: number;
  /** In metres. */
  readonly height: number;
  /** The place on the floor of the group that they belong to, or their own. */
  readonly home: readonly [x: number, z: number];
  /** Somebody who works here. */
  readonly isStaff?: true;
  /** Drives for this team, and is only there when the team plays. */
  readonly team?: Team;
}

/** The people that somebody gives a place to, as different from each other as the hall allows. */
export class Casting {
  private readonly random: Random;
  private readonly used = new Map<string, number>();

  constructor(seed: number) {
    this.random = createRandom(seed);
  }

  /** The next model in one of these poses. */
  find(poses: readonly PoseId[]): number {
    const pose = poses[Math.floor(this.random() * poses.length)]!;
    const fitting = MODELS.flatMap((model, i) => (model.pose === pose ? [i] : []));
    const turn = this.used.get(pose) ?? Math.floor(this.random() * fitting.length);
    this.used.set(pose, turn + 1);
    return fitting[turn % fitting.length]!;
  }

  /** A value between two others. */
  between(low: number, high: number): number {
    return low + (high - low) * this.random();
  }
}

/** People are so many times larger than the parts of a robot, which the soft shade is made for. */
const GRAIN = 5;

/** The box in a limb, which keeps light away from the others. */
function solidOf({ a, b, radius }: Rod): Solid {
  const [from, to] = [new Vector3(...a), new Vector3(...b)];
  const along = to.clone().sub(from);
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize());
  const toPart = new Matrix4().compose(from.add(to).divideScalar(2), turn, new Vector3(1, 1, 1));
  const half = new Vector3(radius * 0.85, along.length() / 2 + radius * 0.5, radius * 0.85);
  return { toPart, toLocal: toPart.clone().invert(), half };
}

function* shadeOf({ positions, normals, rods }: Figure): Steps<Float32Array> {
  const bake = new OcclusionBake(positions, normals, rods.map(solidOf), 0, GRAIN);
  while (!bake.work(POINTS)) yield;
  return bake.light;
}

interface Shaped {
  readonly figure: Figure;
  readonly free: Float32Array;
}

/** Shapes that a hall has made once stay for the next one. */
const shapes = new Map<number, Shaped>();
function* shapeOf(model: number): Steps<Shaped> {
  let shaped = shapes.get(model);
  if (!shaped) {
    const figure = buildFigure(POSES[MODELS[model]!.pose], MODELS[model]!);
    shapes.set(model, (shaped = { figure, free: yield* shadeOf(figure) }));
  }
  return shaped;
}

const roomFor = (people: readonly Person[], numbers = 4): { value: Float32Array } => ({
  value: new Float32Array(people.length * numbers),
});

export class Crowd {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly minds: readonly Mind[];

  private constructor(
    private readonly people: readonly Person[],
    private readonly uniforms: CrowdUniforms,
    lit: Lit,
    seed: number,
  ) {
    this.minds = people.map(({ at, facing, model }, who) => {
      const { pose } = MODELS[model]!;
      const isSeated = POSES[pose].hips[1] < 0.7;
      return new Mind({ at, facing, reach: CHEER[pose] ?? 0, isSeated }, seed * 100 + who);
    });
    const geometry = lit.build({ name: 'member', isPlace: false });
    // The points say how somebody is built, and only the numbers beside them where they stand.
    geometry.boundingSphere = sphereOf(people);
    this.mesh = new Mesh(geometry, crowdMaterial(people.length, uniforms));
  }

  /** Brings these people into the hall, one after the other. */
  static *gather(people: readonly Person[], seed: number): Steps<Crowd> {
    const uniforms = {
      ...{ places: roomFor(people), homes: roomFor(people, 2) },
      ...{ frames: roomFor(people), moves: roomFor(people) },
    };
    const random = createRandom(seed);
    const lit = new Lit();
    for (const [who, person] of people.entries()) {
      dress(lit, uniforms, { person, who, shaped: yield* shapeOf(person.model) }, random);
      yield;
    }
    return new Crowd(people, uniforms, lit, seed);
  }

  /** A driver is only there when the team plays. */
  meet(teams: readonly Team[]): void {
    this.people.forEach(({ at, team }, who) => {
      const isHere = !team || teams.includes(team);
      this.uniforms.places.value[who * 4 + 1] = isHere ? at[1] + FLOOR : AWAY;
    });
  }

  /** `focus` is what everybody came to see. */
  update(seconds: number, focus: Vec3 | null): void {
    const moves = this.uniforms.moves.value;
    this.minds.forEach((mind, who) => moves.set(mind.update(seconds, focus), who * 4));
  }

  /** Something good happened on the field. From 0 to 1: how many of them it moves. */
  cheer(strength: number): void {
    for (const mind of this.minds) mind.cheer(strength);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

function sphereOf(people: readonly Person[]): Sphere {
  const box = new Box3();
  for (const { at } of people) box.expandByPoint(new Vector3(...at));
  // From the floor to raised hands.
  box.max.y += 2.3;
  const sphere = box.getBoundingSphere(new Sphere());
  sphere.radius += 0.5;
  return sphere;
}

interface Dressed {
  readonly person: Person;
  readonly who: number;
  readonly shaped: Shaped;
}

/** Puts one person into the mesh, with the light of this place. */
function dress(
  lit: Lit,
  uniforms: CrowdUniforms,
  { person, who, shaped }: Dressed,
  random: Random,
): void {
  const { at, facing, model, height, isStaff } = person;
  const { figure, free } = shaped;
  const size = height / TALL;
  const pick = (colours: readonly number[]): Color =>
    new Color(colours[Math.floor(random() * colours.length)]!);
  const paints = [TOPS, BOTTOMS, SHOES, SKINS, HAIRS, GADGETS].map(pick);
  const { hair } = MODELS[model]!;
  if (hair === 'scarf' || hair === 'cap') paints[PAINT.hair] = pick(TOPS);
  if (isStaff) paints[PAINT.top] = new Color(STAFF);

  const { hips, neck, left } = figure.pivots;
  uniforms.places.value.set([at[0], at[1] + FLOOR, at[2], facing], who * 4);
  uniforms.homes.value.set(person.home, who * 2);
  uniforms.frames.value.set(
    [hips[1], neck[2], left[1], left[2]].map((v) => v * size),
    who * 4,
  );

  const turn = fromAxisAngle([0, 1, 0], facing);
  const first = lit.next;
  const { positions, normals, joints } = figure;
  const three = (values: readonly number[], i: number): Vec3 => [
    values[i * 3]!,
    values[i * 3 + 1]!,
    values[i * 3 + 2]!,
  ];
  for (let i = 0; i < joints.length; i++) {
    const p = scale(three(positions, i), size);
    const normal = rotate(turn, three(normals, i));
    const place = add(at, rotate(turn, p));
    const color = litColor(paints[figure.paints[i]!]!, place, normal, free[i]!);
    lit.point(p, color, [who, joints[i]!]);
  }
  lit.faces(figure.indices, first);
}
