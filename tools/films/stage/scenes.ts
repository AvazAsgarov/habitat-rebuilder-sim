/** Every take of the films: which match, which moment, which camera. */
import { clamp, type Vec3 } from '../../../src/shared/math';
import { linear, move, settle, smooth, track, type Shot } from './camera';
import { LIFT } from '../../../src/robots/lift';
import { IDLE_SPOT } from '../../../src/render/idle';
import { beside, type Seen } from './cues';
import type { Game } from './play';
import type { Take } from './stage';

const TUBE: Game = { robot: 'roller-tube', seed: 5 };
const LIFTER: Game = { robot: 'tree-lifter', seed: 2 };
const CLASS_BOT: Game = { robot: 'class-bot-plus', seed: 3 };
const DUEL: Game = {
  robot: 'tree-lifter',
  seed: 3,
  foe: { robot: 'roller-tube', skill: 'champion' },
};
/** Somebody turns right too late and crosses the border. */
const HURRY: Game = {
  robot: 'class-bot-plus',
  seed: 3,
  keys: [
    [0.2, 1.75, 'forward'],
    [1.75, 2.3, 'right'],
    [2.2, 3.65, 'forward'],
    [3.9, 6, 'back'],
  ],
};

/** Keys, camera and pause are for players, not for a film, and a film needs larger letters. */
const ONLY_NEWS =
  ':root { font-size: 25px } .key-help, .key-hint, .tools, .counters, .message { visibility: hidden }';

type Lens = Partial<Shot> & { readonly fov: number };
/** A camera beside a moment of the match: metres ahead of the hand, above the floor, to the right. */
const at = (mark: Seen, eye: Vec3, look: Vec3, lens: Lens): Shot => ({
  eye: beside(mark, eye),
  at: beside(mark, look),
  ...lens,
});
/** A camera beside the middle of a robot, with the axes of the field. */
const near = ({ robot: [x, , z] }: Seen, eye: Vec3, look: Vec3, lens: Lens): Shot => ({
  eye: [x + eye[0], eye[1], z + eye[2]],
  at: [x + look[0], look[1], z + look[2]],
  ...lens,
});

/** From the frame of the robot in the hall (ahead, up, to its right) to the field. */
function inShow([ahead, up, right]: Vec3): Vec3 {
  const [cos, sin] = [Math.cos(IDLE_SPOT.heading), Math.sin(IDLE_SPOT.heading)];
  return [IDLE_SPOT.x + cos * ahead + sin * right, up, IDLE_SPOT.z - sin * ahead + cos * right];
}

/** A camera that follows the robot softly and always looks the same way, so that nobody gets lost. */
function walkAlong(): (t: number, seen: Seen) => Shot {
  let [x, z, last] = [0, 0, -1];
  return (t, { robot, tool }) => {
    const [toX, toZ] = [(robot[0] + tool[0]) / 2, (robot[2] + tool[2]) / 2];
    if (t < last || last < 0) [x, z] = [toX, toZ];
    const share = 1 - Math.exp(-2.6 * Math.max(0, t - last));
    [x, z, last] = [x + (toX - x) * share, z + (toZ - z) * share, t];
    return { eye: [x + 0.62, 0.72, z + 0.95], at: [x + 0.04, 0.09, z - 0.03], fov: 40 };
  };
}

/** One robot from the start line, seen from above its half of the field, about six times as fast. */
const building = (game: Game): Take => ({
  game,
  from: 0.1,
  seconds: 7.2,
  speed: () => 6.2,
  every: 3,
  exposures: 12,
  camera: () => ({ eye: [-1.02, 3.1, 2.5], at: [-1.02, 0, -0.06], fov: 45 }),
});

export const SCENES: Readonly<Record<string, Take>> = {
  /** Roller Tube comes in at speed and its tube goes down over the first cone. */
  cone: {
    game: TUBE,
    from: { key: 'grip', plus: -1.75 },
    seconds: 2.4,
    exposures: 24,
    camera: (t, _, mark) => {
      const lens = { focus: mark.tool, lens: 0.004 };
      const from = at(mark, [0.68, 0.045, 0.3], [-0.1, 0.185, 0.02], { fov: 32, ...lens });
      const to = at(mark, [0.5, 0.045, 0.3], [-0.04, 0.16, 0], { fov: 34, ...lens });
      return move(from, to, 0, 2.4)(t);
    },
  },
  /** The same cone from inside the tube. */
  'cone-inside': {
    game: TUBE,
    from: { key: 'pose:pickup-cone', plus: 0.2 },
    seconds: 1.3,
    near: 0.018,
    camera: (_, seen) => ({
      eye: beside(seen, [0.005, seen.tool[1] + 0.13, 0.036]),
      at: beside(seen, [0, seen.tool[1] - 0.05, -0.01]),
      fov: 86,
    }),
  },
  'block-one': {
    game: TUBE,
    from: { key: 'pose:pickup-block', plus: 0.25 },
    seconds: 1.2,
    camera: (t, _, mark) =>
      move(
        at(mark, [0.36, 0.03, -0.3], [0.05, 0.09, 0], { fov: 34, lens: 0.003 }),
        at(mark, [0.36, 0.03, -0.22], [0.05, 0.08, 0], { fov: 34, lens: 0.003 }),
        ...([0, 1.2, linear] as const),
      )(t),
  },
  /** The second block: the tube takes it, then lifts a whole tree. */
  'block-two': {
    game: TUBE,
    from: { key: 'pose:pickup-block', nth: 2, plus: 0.45 },
    seconds: 1.4,
    speed: () => 1.5,
    camera: (t, _, mark) =>
      move(
        at(mark, [0.44, 0.05, 0.2], [0.04, 0.1, 0], { fov: 34, lens: 0.003 }),
        at(mark, [0.4, 0.09, 0.24], [0.02, 0.19, 0], { fov: 36, lens: 0.003 }),
        ...([0.4, 1.4] as const),
      )(t),
  },
  /** Slow motion beside the bumper: wheels climb, the load shakes. */
  bumper: {
    game: TUBE,
    from: { place: 'bumper', plus: -0.4 },
    seconds: 2.5,
    speed: () => 0.34,
    camera: (t, seen, mark) => {
      const ride = seen.robot[2] - mark.robot[2];
      const lens = { fov: 40, lens: 0.004 };
      const from = near(mark, [0.86, 0.07, -0.3 + ride * 0.55], [0, 0.2, -0.06 + ride], lens);
      const to = near(mark, [0.74, 0.07, -0.3 + ride * 0.55], [0, 0.2, -0.06 + ride], lens);
      return move(from, to, 0, 2.5, linear)(t);
    },
  },
  /** The tube goes up and the tree stands in its container. */
  tree: {
    game: TUBE,
    from: { rule: 'S-TREE', plus: -0.55 },
    seconds: 2.4,
    camera: (t, _, mark) => {
      const lens = { focus: mark.tool, lens: 0.003 };
      const from = at(mark, [-0.12, 0.36, 0.38], [0.01, 0.13, 0.02], { fov: 38, ...lens });
      const to = at(mark, [-0.17, 0.33, 0.33], [0.01, 0.12, 0.02], { fov: 38, ...lens });
      return move(from, to, 0, 2.4)(t);
    },
  },
  'robot-class-bot': {
    game: CLASS_BOT,
    from: { key: 'pose:place-2', plus: -0.35 },
    seconds: 1.5,
    speed: () => 1.1,
    labels: false,
    camera: (t, _, mark) =>
      move(
        near(mark, [0.66, 0.26, -0.22], [0, 0.2, -0.14], { fov: 42, lens: 0.003 }),
        near(mark, [0.72, 0.26, -0.04], [0, 0.2, -0.14], { fov: 42, lens: 0.003 }),
        ...([0, 1.5, linear] as const),
      )(t),
  },
  'robot-lifter': {
    game: LIFTER,
    from: { key: 'pose:place-cone', plus: -0.1 },
    seconds: 1.5,
    speed: () => 1.1,
    labels: false,
    camera: (t, _, mark) =>
      move(
        at(mark, [0.34, 0.1, -0.52], [-0.14, 0.17, 0], { fov: 42, lens: 0.003 }),
        at(mark, [0.44, 0.1, -0.42], [-0.12, 0.17, 0], { fov: 42, lens: 0.003 }),
        ...([0, 1.5, linear] as const),
      )(t),
  },
  'robot-tube': {
    game: TUBE,
    from: { key: 'pose:carry', nth: 4, plus: 1.7 },
    seconds: 1.5,
    labels: false,
    camera: (t, seen) =>
      move(
        near(seen, [0.66, 0.12, -0.66], [0, 0.23, 0], { fov: 42, lens: 0.003 }),
        near(seen, [0.78, 0.12, -0.52], [0, 0.23, 0], { fov: 42, lens: 0.003 }),
        ...([0, 1.5, linear] as const),
      )(t),
  },
  /** Both robots leave their Starting Plots; then the camera rises and the whole match flies past. */
  match: {
    game: DUEL,
    from: 0.1,
    seconds: 5,
    speed: (t) => 1 + 51 * smooth(clamp((t - 1.3) / 0.9, 0, 1)),
    exposures: 12,
    shutter: 0.35,
    labels: false,
    display: true,
    // At this speed the news would come too late to be true.
    css: `${ONLY_NEWS} .banner { visibility: hidden }`,
    camera: track([
      [0, { eye: [-0.2, 0.8, 3.7], at: [0, 0.12, 0.6], fov: 52 }],
      [1.3, { eye: [-0.1, 1, 3.65], at: [0, 0.1, 0.5], fov: 52 }],
      [2.9, { eye: [0, 4.25, 1.2], at: [0, 0, -0.32], fov: 56 }],
      [5, { eye: [0, 4.2, 0.85], at: [0, 0, -0.3], fov: 55 }],
    ]),
  },
  /** A robot crosses the border and the display says what that costs and why. */
  penalty: {
    game: HURRY,
    from: { rule: 'P-CROSS', plus: -0.65 },
    seconds: 2.6,
    display: true,
    css: ONLY_NEWS,
    camera: (t) =>
      move(
        { eye: [1.0, 0.24, 0.02], at: [-0.12, 0.14, -0.74], fov: 40, lens: 0.003 },
        { eye: [0.95, 0.28, 0.06], at: [0.02, 0.14, -0.74], fov: 40, lens: 0.003 },
        ...([0, 1.6, settle] as const),
      )(t),
  },
  /** The last tree, the last seconds and the field after the match, in one shot. */
  finish: {
    game: DUEL,
    from: { rule: 'S-TREE', nth: -1, plus: -0.8 },
    seconds: 6.4,
    // Real time while the tree lands; then the clock runs down faster.
    speed: (t) => 1 + 3.4 * smooth(clamp((t - 1.1) / 0.6, 0, 1)),
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) =>
      track([
        [0, near(mark, [0.62, 0.5, 0.5], [0.02, 0.12, -0.24], { fov: 42, lens: 0.003 })],
        [1.2, near(mark, [0.6, 0.55, 0.6], [0.02, 0.14, -0.22], { fov: 42, lens: 0.003 })],
        [3.4, { eye: [0, 0.95, 0.5], at: [0, 0, -1.12], fov: 50 }],
        [6.4, { eye: [0, 1.02, 0.66], at: [0, 0, -1.1], fov: 50 }],
      ])(t),
  },

  // Loops for the README
  'build-class-bot': building(CLASS_BOT),
  'build-lifter': building(LIFTER),
  'build-tube': building(TUBE),
  /** Both robots bring their first tree at nearly the same time. */
  duel: {
    game: DUEL,
    from: { rule: 'S-TREE', plus: -3.2 },
    every: 3,
    seconds: 6,
    exposures: 12,
    display: true,
    css: ONLY_NEWS,
    camera: move(
      { eye: [0, 0.78, 0.42], at: [0, 0.02, -1.1], fov: 52 },
      { eye: [0, 0.7, 0.2], at: [0, 0.02, -1.2], fov: 52 },
      ...([0, 6, linear] as const),
    ),
  },
  /** The cameras of the player, changed with C. */
  cameras: {
    game: LIFTER,
    from: { key: 'pose:carry', nth: 4, plus: 0.6 },
    every: 3,
    seconds: 7.5,
    exposures: 6,
    display: true,
    css: ':root { font-size: 25px } .key-help, .key-hint { visibility: hidden }',
    camera: [
      [0, 'driver'],
      [1.9, 'chase'],
      [3.8, 'top'],
      [5.7, 'claw'],
    ],
  },
  /** A robot in the hall, turned and looked at from near, down to the teeth of its gears. */
  gears: {
    game: { show: 'roller-tube' },
    from: 1,
    every: 3,
    seconds: 7,
    speed: () => 0,
    camera: (t) => {
      const whole = (angle: number): Shot => ({
        eye: inShow([Math.cos(angle) * 1.15, 0.42, Math.sin(angle) * 1.15]),
        at: inShow([0.06, 0.2, 0]),
        fov: 34,
      });
      const [x, y] = LIFT.pivot;
      const gear = (ahead: number, far: number): Shot => ({
        eye: inShow([x + ahead, y + 0.05, far]),
        at: inShow([x + 0.01, y - 0.03, 0.05]),
        fov: 34,
        lens: 0.002,
      });
      return track([
        [0, whole(0.3)],
        [2.2, whole(1.3)],
        [3.8, gear(0.09, 0.36)],
        [5, gear(-0.05, 0.34)],
        [7, whole(0.3 + 2 * Math.PI)],
      ])(t);
    },
  },

  /** The whole way to a first tree in real time, with the keys. The camera walks along. */
  'first-tree': {
    game: CLASS_BOT,
    from: 0.4,
    seconds: 38,
    exposures: 12,
    ring: true,
    keys: true,
    camera: walkAlong(),
  },
};
