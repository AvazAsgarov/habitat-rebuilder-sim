/** The way one robot drove: recorded once, stored as text, and shown again beside the next run. */
import manifest from '../../package.json' with { type: 'json' };
import { getRobot, ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { clamp, type Quat, type Transform } from '../shared/math';
import { compose, inverse } from '../shared/transform';
import { fromText, toText } from './packing';

const { version } = manifest;

export interface Track {
  readonly robotId: string;
  /** Length of the run. */
  readonly seconds: number;
  /** Version of the simulator that recorded it: another physics is another race. */
  readonly version: string;
  /** Positions of all parts of the robot, several times a second, packed as text. */
  readonly samples: string;
}

/** All parts and then all wheels of one robot, seven numbers each, like in a SceneFrame. */
type Pose = Float32Array;

export interface Run {
  readonly seconds: number;
  /** The robot at a time of the run, or at its nearest end. */
  poseAt(seconds: number): Pose;
}

/** Between two samples the picture blends. The robot moves less than 8 cm meanwhile. */
const SAMPLES_PER_SECOND = 20;
/** A longer run than any drill allows. */
const MOST_SECONDS = 600;
const STRIDE = 7;
/** Positions are rounded to 0.1 mm, and the four numbers of a rotation to about 0.02 degrees. */
const STEPS_PER_METRE = 10_000;
const STEPS_PER_TURN = 4096;
/**
 * Every joint trembles a little. A number that has changed by no more than so many steps stays as it
 * is: together at most 0.5 mm and 0.1 degrees, and the text becomes much shorter.
 */
const TREMBLES = { position: 2, rotation: 1.5 } as const;

const countFor = (seconds: number): number => Math.ceil(seconds * SAMPLES_PER_SECOND) + 1;

export function packTrack(robotId: string, run: Run): Track {
  const { seconds } = run;
  const parents = parentsOf(getRobot(robotId));
  const samples: number[][] = [];
  for (let i = 0; i < countFor(seconds); i++) {
    const pose = run.poseAt(Math.min(i / SAMPLES_PER_SECOND, seconds));
    samples.push(rounded(pose, parents, samples.at(-1)));
  }
  return { robotId, seconds, version, samples: toText(samples) };
}

/** The run of a stored track, or null when it is broken, foreign, or of a robot that has changed. */
export function unpackTrack(track: Partial<Track> | null): Run | null {
  const { robotId, seconds = 0, samples: text } = track ?? {};
  if (!(seconds > 0 && seconds <= MOST_SECONDS) || typeof text !== 'string') return null;
  const robot = ROBOTS.find(({ id }) => id === robotId);
  if (!robot) return null;
  const parents = parentsOf(robot);
  const samples = fromText(text, countFor(seconds), parents.length * STRIDE);
  if (!samples) return null;
  const poses = samples.map((numbers) => restored(numbers, parents));
  return {
    seconds,
    poseAt(time) {
      const at = clamp(time, 0, seconds);
      const before = Math.min(Math.floor(at * SAMPLES_PER_SECOND), poses.length - 2);
      const start = before / SAMPLES_PER_SECOND;
      const end = Math.min((before + 1) / SAMPLES_PER_SECOND, seconds);
      return blend(poses[before]!, poses[before + 1]!, (at - start) / (end - start));
    },
  };
}

/**
 * For every body the one it hangs on, as a position in the pose; the frame hangs on nothing. Counted
 * from there, a body moves only when its own joint does.
 */
function parentsOf({ parts, wheels, joints }: RobotDefinition): number[] {
  const indexOf = (part: string): number => parts.findIndex(({ id }) => id === part);
  return [
    ...parts.map(({ id }) => indexOf(joints.find(({ child }) => child === id)?.parent ?? '')),
    ...wheels.map(() => 0),
  ];
}

/** Whole numbers for one sample. */
function rounded(pose: Pose, parents: readonly number[], before?: readonly number[]): number[] {
  const numbers: number[] = [];
  /** The bodies as they will come back, so that the rounding of one does not add to the next. */
  const placed: Transform[] = [];
  parents.forEach((parent, body) => {
    const at = body * STRIDE;
    const from = placed[parent];
    const world = transformAt(pose, at);
    const { position, rotation } = from ? compose(inverse(from), world) : world;
    // A quaternion and its opposite are the same rotation: the one closer to the last sample.
    const isOpposite =
      before && rotation.reduce((sum, value, i) => sum + value * before[at + 3 + i]!, 0) < 0;
    const turn = isOpposite ? -STEPS_PER_TURN : STEPS_PER_TURN;
    const add = (value: number, trembles: number): void => {
      const old = before?.[numbers.length];
      const stays = old !== undefined && Math.abs(value - old) <= trembles;
      numbers.push(stays ? old : Math.round(value));
    };
    for (const value of position) add(value * STEPS_PER_METRE, TREMBLES.position);
    for (const value of rotation) add(value * turn, TREMBLES.rotation);
    placed.push(placedBy(numbers, at, from));
  });
  return numbers;
}

function restored(numbers: readonly number[], parents: readonly number[]): Pose {
  const pose = new Float32Array(numbers.length);
  const placed: Transform[] = [];
  parents.forEach((parent, body) => {
    const transform = placedBy(numbers, body * STRIDE, placed[parent]);
    placed.push(transform);
    pose.set([...transform.position, ...transform.rotation], body * STRIDE);
  });
  return pose;
}

const placedBy = (numbers: readonly number[], at: number, from?: Transform): Transform => {
  const own = transformOf(numbers, at);
  return from ? compose(from, own) : own;
};

const transformAt = (pose: Pose, at: number): Transform => ({
  position: [pose[at]!, pose[at + 1]!, pose[at + 2]!],
  rotation: [pose[at + 3]!, pose[at + 4]!, pose[at + 5]!, pose[at + 6]!],
});

const transformOf = (numbers: readonly number[], at: number): Transform => ({
  position: [
    numbers[at]! / STEPS_PER_METRE,
    numbers[at + 1]! / STEPS_PER_METRE,
    numbers[at + 2]! / STEPS_PER_METRE,
  ],
  rotation: unit([numbers[at + 3]!, numbers[at + 4]!, numbers[at + 5]!, numbers[at + 6]!]),
});

function unit([x, y, z, w]: Quat): Quat {
  const size = Math.hypot(x, y, z, w) || 1;
  return [x / size, y / size, z / size, w / size];
}

function blend(from: Pose, to: Pose, share: number): Pose {
  const pose = new Float32Array(from.length);
  for (let at = 0; at < pose.length; at += STRIDE) {
    for (let i = at; i < at + 3; i++) pose[i] = from[i]! + share * (to[i]! - from[i]!);
    const [a, b] = [transformAt(from, at).rotation, transformAt(to, at).rotation];
    const sign = a.reduce((sum, value, i) => sum + value * b[i]!, 0) < 0 ? -1 : 1;
    const mixed = a.map((value, i) => value + share * (sign * b[i]! - value));
    pose.set(unit(mixed as unknown as Quat), at + 3);
  }
  return pose;
}
