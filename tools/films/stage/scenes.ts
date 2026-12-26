/** Every take of the films: which match, which moment, which camera. */
import { clamp, type Vec3 } from '../../../src/shared/math';
import { linear, move, smooth, track, type Shot } from './camera';
import { LIFT } from '../../../src/robots/lift';
import { IDLE_SPOTS } from '../../../src/render/idle';
import { beside, type Seen } from './cues';
import {
  CLASS_BOT,
  CRASH,
  DRILL,
  DUEL,
  FRIENDS,
  LESSON,
  LIFTER,
  MATCH,
  PRECISION,
  STRAYS,
  TUBE,
} from './games';
import type { Game } from './play';
import { withClearView } from './sight';
import type { Take } from './take';

/**
 * Keys, camera and pause are for players, not for a film. And a film needs larger letters: in the
 * README it is less than half as wide.
 */
const ONLY_NEWS = `:root { font-size: 36px }
  :is(.key-help, .key-hint, .tools, .counters, .message) { visibility: hidden }`;

/**
 * Of the replay only the word, the score and the card stay. The list and the buttons take no room, so
 * the camera puts the spot into the middle.
 */
const ONLY_RULING = `:root { font-size: 34px }
  .replay { grid-template: auto minmax(0, 1fr) 0 / minmax(0, 1fr) 0 }
  .replay :is(.scenes, .deck) { width: 0; height: 0; margin: 0; padding: 0; overflow: hidden }
  .replay :is(.scenes, .deck, .spot-keys) { visibility: hidden }`;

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

/** Both ends of a move, turned about the hand until no cone and no bumper hides it. */
const clear = ({ tool, things = [] }: Seen, from: Shot, to: Shot): readonly [Shot, Shot] =>
  withClearView([from, to] as const, tool, things);

/** From the frame of the robot in the hall (ahead, up, to its right) to the field. */
function inShow([ahead, up, right]: Vec3): Vec3 {
  const [cos, sin] = [Math.cos(IDLE_SPOTS.blue.heading), Math.sin(IDLE_SPOTS.blue.heading)];
  return [
    IDLE_SPOTS.blue.x + cos * ahead + sin * right,
    up,
    IDLE_SPOTS.blue.z - sin * ahead + cos * right,
  ];
}

/** A camera that follows the robot softly and always looks the same way, so that nobody gets lost. */
function walkAlong(): (t: number, seen: Seen) => Shot {
  let [x, z, last] = [0, 0, -1];
  return (t, { robot, tool }) => {
    const [toX, toZ] = [(robot[0] + tool[0]) / 2, (robot[2] + tool[2]) / 2];
    if (t < last || last < 0) [x, z] = [toX, toZ];
    const share = 1 - Math.exp(-4.5 * Math.max(0, t - last));
    [x, z, last] = [x + (toX - x) * share, z + (toZ - z) * share, t];
    // The wheels stay above the strip with the keys, also on the way back, and the claw stays below
    // the words
    return { eye: [x + 0.52, 0.74, z + 1.07], at: [x - 0.08, 0.08, z + 0.07], fov: 43 };
  };
}

/** One robot from the start line, seen from above its half of the field, about six times as fast. */
const building = (game: Game): Take => ({
  game,
  from: 0.1,
  seconds: 7.2,
  speed: () => 6.2,
  exposures: 12,
  camera: () => ({ eye: [-0.98, 3.1, 2.56], at: [-0.98, 0, 0], fov: 47 }),
});

export const SCENES: Readonly<Record<string, Take>> = {
  // The trailer, in the order of its match: so the stage plays the match only once
  /** The three robots of the menu. The camera flies once round, and the next one stands there. */
  robots: {
    game: {
      show: [
        [0, 'class-bot-plus'],
        [1.15, 'tree-lifter'],
        [2.25, 'roller-tube'],
      ],
    },
    from: 1.2,
    seconds: 3.4,
    exposures: 24,
    camera: (t) => {
      const round = (middle: number): number => smooth(clamp((t - middle) / 0.56 + 0.5, 0, 1));
      const angle = 0.55 + 0.32 * t + 2 * Math.PI * (round(1.15) + round(2.25));
      const near = 1.02 - 0.05 * t;
      return {
        eye: inShow([Math.cos(angle) * near, 0.3, Math.sin(angle) * near]),
        at: inShow([0.05, 0.2, 0]),
        fov: 36,
        lens: 0.004,
      };
    },
  },
  /** The last moment of the countdown, then both robots drive off. */
  start: {
    game: MATCH,
    from: -0.8,
    seconds: 2.2,
    // A bot looks round for a second before it drives.
    speed: (t) => 1 + 1.4 * smooth(clamp((t - 0.9) / 0.4, 0, 1)),
    labels: false,
    display: true,
    css: ONLY_NEWS,
    camera: move(
      { eye: [0, 0.78, 3.6], at: [0, 0.1, 0.4], fov: 56 },
      { eye: [0, 0.6, 3.15], at: [0, 0.1, 0.2], fov: 56 },
      ...([0, 2.2, linear] as const),
    ),
  },
  /** Roller Tube comes in at speed and its tube goes down over the first cone. */
  cone: {
    game: MATCH,
    from: { key: 'grip', plus: -1.25 },
    seconds: 2.4,
    exposures: 24,
    camera: (t, _, mark) => {
      const lens = { focus: mark.tool, lens: 0.004 };
      const from = at(mark, [0.68, 0.045, 0.3], [-0.1, 0.185, 0.02], { fov: 32, ...lens });
      const to = at(mark, [0.5, 0.045, 0.3], [-0.04, 0.16, 0], { fov: 34, ...lens });
      return move(...clear(mark, from, to), 0, 2.4)(t);
    },
  },
  /** The same cone from inside the tube. */
  'cone-inside': {
    game: MATCH,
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
    game: MATCH,
    from: { key: 'pose:pickup-block', plus: 0.25 },
    seconds: 1.2,
    camera: (t, _, mark) =>
      move(
        ...clear(
          mark,
          at(mark, [0.36, 0.03, -0.3], [0.05, 0.09, 0], { fov: 34, lens: 0.003 }),
          at(mark, [0.36, 0.03, -0.22], [0.05, 0.08, 0], { fov: 34, lens: 0.003 }),
        ),
        ...([0, 1.2, linear] as const),
      )(t),
  },
  /** The second block: the tube takes it, then lifts a whole tree. */
  'block-two': {
    game: MATCH,
    from: { key: 'pose:pickup-block', nth: 2, plus: 0.45 },
    seconds: 1.4,
    speed: () => 1.5,
    camera: (t, _, mark) =>
      move(
        ...clear(
          mark,
          at(mark, [0.44, 0.05, 0.2], [0.04, 0.1, 0], { fov: 34, lens: 0.003 }),
          at(mark, [0.4, 0.09, 0.24], [0.02, 0.19, 0], { fov: 36, lens: 0.003 }),
        ),
        ...([0.4, 1.4] as const),
      )(t),
  },
  /** Slow motion beside the bumper: wheels climb, the load shakes. */
  bumper: {
    game: MATCH,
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
    game: MATCH,
    from: { rule: 'S-TREE', plus: -0.55 },
    seconds: 2.4,
    camera: (t, _, mark) => {
      const lens = { focus: mark.tool, lens: 0.003 };
      const from = at(mark, [-0.12, 0.36, 0.38], [0.01, 0.13, 0.02], { fov: 38, ...lens });
      const to = at(mark, [-0.17, 0.33, 0.33], [0.01, 0.12, 0.02], { fov: 38, ...lens });
      return move(from, to, 0, 2.4)(t);
    },
  },
  /** Its last picture is what a chat shows for a link: one tree, and what it is worth. */
  share: {
    game: MATCH,
    from: { rule: 'S-TREE', plus: -0.2 },
    seconds: 0.7,
    exposures: 24,
    camera: (_t, _seen, mark) => by(mark, [0.86, 0.48, 0.71], [-0.05, 0.165, 0.14], { fov: 38 }),
  },
  /** A whole match in fast motion. Both robots stay in the picture, from the pieces to the containers. */
  match: {
    game: MATCH,
    from: 24,
    seconds: 2.2,
    speed: () => 57,
    exposures: 12,
    shutter: 0.35,
    labels: false,
    display: true,
    // At this speed the news would come too late to be true.
    css: `${ONLY_NEWS} .banner { visibility: hidden }`,
    camera: move(
      { eye: [0, 2.5, 3.2], at: [0, 0.04, -0.06], fov: 51 },
      { eye: [0, 2.3, 3.12], at: [0, 0.04, -0.06], fov: 51 },
      ...([0, 2.2, linear] as const),
    ),
  },
  /** The last tree lands and wins the match, a few seconds before the end. */
  finish: {
    game: MATCH,
    from: { rule: 'S-TREE', nth: -1, plus: -0.9 },
    seconds: 2.6,
    exposures: 24,
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) => {
      const lens = { fov: 40, focus: mark.tool, lens: 0.003 };
      const from = by(mark, [0.62, 0.36, 0.42], [-0.02, 0.16, 0.08], lens);
      const to = by(mark, [0.55, 0.34, 0.36], [-0.02, 0.12, 0.08], lens);
      return move(from, to, 0, 2.6)(t);
    },
  },
  /** The tree that won, from near. The name of the simulator lies over it. */
  closing: {
    game: MATCH,
    // Half a second after the take before it, or the match is played again from the start.
    from: { rule: 'S-TREE', nth: -1, plus: 2.3 },
    seconds: 3,
    // So near and so out of focus, fewer exposures would show as double edges.
    exposures: 32,
    labels: false,
    camera: (t, _, mark) => {
      const lens = { fov: 40, focus: mark.tool, lens: 0.006 };
      const from = by(mark, [0.52, 0.34, 0.34], [-0.03, 0.1, 0.06], lens);
      const to = by(mark, [0.41, 0.31, 0.27], [-0.03, 0.09, 0.05], lens);
      return move(from, to, 0, 3, linear)(t);
    },
  },
  /** The clock is at zero. The points are counted, and the camera walks to the last tree. */
  result: {
    game: MATCH,
    from: { moment: 'end', plus: -0.25 },
    seconds: 3.4,
    display: true,
    labels: false,
    // A film leaves time for the winner and the points, and for nothing else.
    css: `${ONLY_NEWS} .result :is(.menu, .played-with, .next-step, .not-saved), .banner {
      visibility: hidden }`,
    camera: [],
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
        near(mark, [0.12, 0.27, 0.8], [0.36, 0.25, 0], { fov: 58, lens: 0.003 }),
        near(mark, [0.28, 0.26, 0.78], [0.54, 0.25, 0], { fov: 58, lens: 0.003 }),
        ...([0, 2.6] as const),
      )(t),
  },

  /** A drill: the robot comes home over the bumper, and the best run so far is behind it. */
  drill: {
    game: DRILL,
    // Until just before the result.
    from: { place: 'bumper', nth: 2, plus: -1.5 },
    seconds: 2.6,
    display: true,
    labels: false,
    css: ONLY_NEWS,
    camera: (t, _, mark) =>
      move(
        near(mark, [1.05, 0.52, 1.1], [0.1, 0.2, -0.25], { fov: 46, lens: 0.003 }),
        near(mark, [1.25, 0.6, 1.25], [0, 0.2, 0.3], { fov: 46, lens: 0.003 }),
        ...([0, 2.6, linear] as const),
      )(t),
  },

  // Loops for the README
  /** The replay stops at the decision, and only what the rule is about stays bright. */
  replay: {
    game: STRAYS,
    // The scene ends two seconds after the decision, so the match has to be that far.
    from: { rule: 'P-FIELD', plus: 2.5 },
    seconds: 5.8,
    exposures: 12,
    replay: 'P-FIELD',
    display: true,
    css: ONLY_RULING,
    camera: [],
  },
  /** The whole run against the clock, with the own best run beside it as a robot of glass. */
  'ramp-run': {
    game: DRILL,
    from: { moment: 'step', nth: 2, plus: -0.4 },
    seconds: 4.4,
    exposures: 12,
    display: true,
    labels: false,
    css: ONLY_NEWS,
    camera: () => ({ eye: [0.14, 0.98, 0.33], at: [-1.3, 0.3, 0.16], fov: 48 }),
  },
  /** A whole tree goes down between two walls and a finished tree, and rules show the room. */
  precision: {
    game: PRECISION,
    from: { key: 'pose:place-1', plus: -1.5 },
    // After the end one rule stays, the one that counts. The display has no number before.
    seconds: { moment: 'end', plus: 0.8 },
    exposures: 12,
    labels: false,
    // Above the next container: the robot comes from the left and hides none of the four rules.
    camera: () => ({ eye: [-0.48, 0.86, -1.68], at: [-1.15, 0.13, -1.43], fov: 37 }),
  },
  'build-class-bot': building(CLASS_BOT),
  'build-lifter': building(LIFTER),
  'build-tube': building(TUBE),
  /** Both robots bring their first tree at nearly the same time. */
  duel: {
    game: DUEL,
    from: { rule: 'S-TREE', plus: -2.5 },
    seconds: 4.4,
    exposures: 12,
    display: true,
    css: ONLY_NEWS,
    camera: move(
      { eye: [0, 0.44, 0.72], at: [0, 0.27, -1.4], fov: 50 },
      { eye: [0, 0.42, 0.55], at: [0, 0.27, -1.4], fov: 50 },
      ...([0, 4.4, linear] as const),
    ),
  },
  /**
   * Two friends, a half for each. Both bring their second tree over the bumper: red gets ahead with it
   * and drives back, and blue draws level. From behind the containers both robots are in the picture
   * the whole time.
   */
  friends: {
    game: FRIENDS,
    from: { rule: 'S-TREE', team: 'red', nth: 2, plus: -2.5 },
    seconds: 5.6,
    exposures: 12,
    display: true,
    css: `${ONLY_NEWS} .two-page-keys { visibility: hidden }`,
    camera: (_t, _seen, _mark, team) => {
      const side = team === 'red' ? 1 : -1;
      return { eye: [side * 1.5, 0.96, -2.34], at: [side * 0.97, 0.24, -1.1], fov: 54 };
    },
  },
  /** The cameras of the player, changed with C. */
  cameras: {
    game: LIFTER,
    from: { key: 'pose:carry', nth: 4, plus: 0.6 },
    seconds: 6,
    exposures: 6,
    display: true,
    css: ':root { font-size: 24px } .key-help, .key-hint { visibility: hidden }',
    camera: [
      [0, 'driver'],
      [1.5, 'chase'],
      [3, 'top'],
      [4.5, 'claw'],
    ],
  },
  /** A robot in the hall, turned and looked at from near, down to the teeth of its gears. */
  gears: {
    game: { show: [[0, 'roller-tube']] },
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

  /** What somebody sees who opens the page for the first time. */
  menu: {
    game: { show: [[0, 'class-bot-plus']] },
    from: 0,
    seconds: 3,
    exposures: 6,
    display: true,
    css: ':root { font-size: 22px }',
    camera: [],
  },
  /** The whole way to a first tree in real time, with the keys. The camera walks along. */
  'first-tree': {
    game: LESSON,
    from: 0.1,
    seconds: { rule: 'S-TREE', plus: 2.6 },
    exposures: 12,
    ring: true,
    keys: true,
    camera: walkAlong(),
  },
  /** The same tree once the robot has left: what the tutorial shows first, as the goal. */
  goal: {
    game: LESSON,
    from: { rule: 'S-TREE', plus: 3.3 },
    seconds: 2.8,
    labels: false,
    camera: (t, _, mark) =>
      move(
        by(mark, [0.35, 0.5, -0.07], [-0.02, 0.025, 0.02], {
          fov: 30,
          focus: mark.tool,
          lens: 0.004,
        }),
        by(mark, [0.29, 0.46, 0.0], [-0.02, 0.025, 0.02], {
          fov: 30,
          focus: mark.tool,
          lens: 0.004,
        }),
        ...([0, 2.8, linear] as const),
      )(t),
  },
};
