/** Every take of the films: which match, which moment, which camera. */
import { clamp, type Vec3 } from '../../../src/shared/math';
import { linear, move, settle, smooth, track, type Shot } from './camera';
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

/** Keys, camera and pause are for players, not for a film. */
const ONLY_NEWS = '.key-help, .key-hint, .tools, .counters { visibility: hidden }';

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
  /** Both robots leave their Starting Plots. */
  start: {
    game: DUEL,
    from: 0.25,
    seconds: 2,
    camera: move(
      { eye: [-0.1, 0.42, -0.3], at: [0, 0.2, 1.4], fov: 50 },
      { eye: [0, 0.62, -0.5], at: [0, 0.14, 1.3], fov: 50 },
      ...([0, 2, linear] as const),
    ),
  },
  /** The whole match from above, one minute in one second. */
  match: {
    game: DUEL,
    from: 2,
    seconds: 3,
    speed: () => 58,
    exposures: 12,
    shutter: 0.35,
    labels: false,
    display: true,
    css: ONLY_NEWS,
    camera: move(
      { eye: [0, 4.4, 1.5], at: [0, 0, -0.02], fov: 46 },
      { eye: [0, 3.9, 0.9], at: [0, 0, -0.2], fov: 46 },
      ...([0, 3, smooth] as const),
    ),
  },
  /** A robot crosses the border and the display says what that costs and why. */
  penalty: {
    game: HURRY,
    from: { rule: 'P-CROSS', plus: -0.65 },
    seconds: 2.8,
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
    seconds: 6.6,
    // Real time while the tree lands; then the clock runs down faster.
    speed: (t) => 1 + 3.4 * smooth(clamp((t - 1.1) / 0.6, 0, 1)),
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) =>
      track([
        [0, near(mark, [0.62, 0.5, 0.5], [0.02, 0.12, -0.24], { fov: 42, lens: 0.003 })],
        [1.2, near(mark, [0.6, 0.55, 0.6], [0.02, 0.14, -0.22], { fov: 42, lens: 0.003 })],
        [3.4, { eye: [0, 1.1, 0.75], at: [0, 0.02, -1.05], fov: 46 }],
        [6.6, { eye: [0, 1.25, 1.05], at: [0, 0.02, -1], fov: 46 }],
      ])(t),
  },
};
