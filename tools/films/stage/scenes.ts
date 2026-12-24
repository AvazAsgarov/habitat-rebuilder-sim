/** Every take of the films: which match, which moment, which camera. */
import { clamp, type Vec3 } from '../../../src/shared/math';
import { linear, move, smooth, track, type Shot } from './camera';
import { LIFT } from '../../../src/robots/lift';
import { MATCH_SECONDS } from '../../../src/spec/rules';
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
/** The player takes time between the trees, and the last one decides the match. */
const CLOSE: Game = {
  robot: 'tree-lifter',
  seed: 3,
  trees: 5,
  isLateWin: true,
  foe: { robot: 'roller-tube', skill: 'regular' },
};
/** Somebody hurries through the nursery and does not look where the bot stands. */
const CRASH: Game = {
  ...DUEL,
  keys: [
    [0.2, 0.72, 'forward'],
    [0.72, 1.38, 'right'],
    [1.38, 3.6, 'forward'],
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

/** A camera beside the place where a hand grips, with the axes of the field. */
const by = ({ tool: [x, , z] }: Seen, eye: Vec3, look: Vec3, lens: Lens): Shot => ({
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
  /** Both robots go for the containers, seen from the floor beside the field. */
  passing: {
    game: DUEL,
    from: { place: 'bumper', plus: -1.15 },
    seconds: 1.9,
    labels: false,
    camera: (t, seen, mark) => {
      const ride = seen.robot[2] - mark.robot[2];
      const from = near(mark, [-1.02, 0.17, -0.2], [0.3, 0.17, ride - 0.05], { fov: 46 });
      const to = near(mark, [-0.98, 0.17, -0.34], [0.3, 0.17, ride - 0.02], { fov: 46 });
      return { ...move(from, to, 0, 1.9, linear)(t), focus: seen.robot, lens: 0.002 };
    },
  },
  /** The same match in fast motion, above the containers that fill up. */
  match: {
    game: CLOSE,
    from: 20,
    seconds: 2.2,
    speed: () => 58,
    exposures: 12,
    shutter: 0.35,
    labels: false,
    display: true,
    // At this speed the news would come too late to be true.
    css: `${ONLY_NEWS} .banner { visibility: hidden }`,
    camera: move(
      { eye: [0, 3.3, 2.1], at: [0, 0, -0.42], fov: 50 },
      { eye: [0, 2.9, 1.5], at: [0, 0, -0.56], fov: 50 },
      ...([0, 2.2, linear] as const),
    ),
  },
  /** A robot runs into the bot and the display says what that costs and why. */
  penalty: {
    game: CRASH,
    from: { rule: 'P-HIT', plus: -0.75 },
    seconds: 2.6,
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) =>
      move(
        near(mark, [0.02, 0.27, 1], [0.24, 0.2, 0], { fov: 52, lens: 0.003 }),
        near(mark, [0.16, 0.26, 0.98], [0.44, 0.2, 0], { fov: 52, lens: 0.003 }),
        ...([0, 2.6] as const),
      )(t),
  },
  /** The last tree lands, wins the match, and the camera stays with it. */
  finish: {
    game: CLOSE,
    from: { rule: 'S-TREE', nth: -1, plus: -0.8 },
    seconds: 5.4,
    // So near and so out of focus, fewer exposures would show as double edges.
    exposures: 32,
    // Real time while the tree lands; then the clock runs down, and ends when the camera is near.
    speed: (t, { time }) => {
      const faster = (MATCH_SECONDS - time) / 1.5 - 1;
      return 1 + faster * smooth(clamp((t - 1.3) / 0.4, 0, 1));
    },
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) => {
      const lens = { fov: 40, focus: mark.tool };
      return track([
        [0, by(mark, [0.62, 0.36, 0.42], [-0.02, 0.16, 0.08], { ...lens, lens: 0.003 })],
        [1.3, by(mark, [0.59, 0.35, 0.39], [-0.02, 0.14, 0.08], { ...lens, lens: 0.003 })],
        [3, by(mark, [0.52, 0.34, 0.34], [-0.03, 0.1, 0.06], { ...lens, lens: 0.006 })],
        [5.4, by(mark, [0.41, 0.31, 0.27], [-0.03, 0.09, 0.05], { ...lens, lens: 0.006 })],
      ])(t);
    },
  },

  // Loops for the README
  'build-class-bot': building(CLASS_BOT),
  'build-lifter': building(LIFTER),
  'build-tube': building(TUBE),
  /** Both robots bring their first tree at nearly the same time. */
  duel: {
    game: DUEL,
    from: { rule: 'S-TREE', plus: -2.6 },
    seconds: 4.6,
    exposures: 12,
    display: true,
    css: ONLY_NEWS,
    camera: move(
      { eye: [0, 0.78, 0.42], at: [0, 0.02, -1.1], fov: 52 },
      { eye: [0, 0.7, 0.2], at: [0, 0.02, -1.2], fov: 52 },
      ...([0, 4.6, linear] as const),
    ),
  },
  /** The cameras of the player, changed with C. */
  cameras: {
    game: LIFTER,
    from: { key: 'pose:carry', nth: 4, plus: 0.6 },
    seconds: 6,
    exposures: 6,
    display: true,
    css: ':root { font-size: 25px } .key-help, .key-hint { visibility: hidden }',
    camera: [
      [0, 'driver'],
      [1.5, 'chase'],
      [3, 'top'],
      [4.5, 'claw'],
    ],
  },
  /** A robot in the hall, turned and looked at from near, down to the teeth of its gears. */
  gears: {
    game: { show: 'roller-tube' },
    from: 1,
    seconds: 6,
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
        [1.8, whole(1.3)],
        [3.2, gear(0.09, 0.36)],
        [4.3, gear(-0.05, 0.34)],
        [6, whole(0.3 + 2 * Math.PI)],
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
