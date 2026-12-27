/**
 * The trailer, in the order of its story. The takes of one match follow each other in time, so the
 * stage plays each match only once.
 */
import { clamp } from '../../../../src/shared/math';
import { linear, move, settle, smooth } from '../camera';
import { DRILL, JUDGED, LOST, MATCH } from '../games';
import { LARGE_PAGE, ONLY_NEWS, ONLY_RULING, ONLY_CALLS, ONLY_CURVES } from '../looks';
import type { Take } from '../take';
import { at, by, clear, inShow, near } from '../views';

/** The scoreboard and the people beside it, seen from the field: once after a defeat, once after a win. */
const BOARD = {
  from: { eye: [0.75, 1.02, 0.35], at: [0.86, 1.2, -3.4], fov: 33 },
  to: { eye: [0.7, 1.04, -0.05], at: [0.82, 1.2, -3.4], fov: 33 },
} as const;

export const TRAILER_TAKES: Readonly<Record<string, Take>> = {
  // The first match
  /** The hall before the start: past the drivers, down to the field. */
  hall: {
    game: LOST,
    // Nobody moves before the start but the people, and they take their time.
    from: -2.9,
    seconds: 4.2,
    speed: () => 0.42,
    labels: false,
    camera: move(
      { eye: [1.05, 2.5, 5.6], at: [0.1, 0.95, -2.2], fov: 40, lens: 0.012 },
      { eye: [0.35, 1.62, 3.7], at: [0.1, 0.72, -2.2], fov: 40, lens: 0.012 },
      ...([0, 4.2, linear] as const),
    ),
  },
  /** The last moment of the countdown, then both robots drive off. */
  start: {
    game: LOST,
    from: -0.9,
    seconds: 2.4,
    // A bot looks round for a second before it drives.
    speed: (t) => 1 + 1.4 * smooth(clamp((t - 1) / 0.4, 0, 1)),
    labels: false,
    display: true,
    css: ONLY_NEWS,
    camera: move(
      { eye: [-0.95, 0.66, 2.62], at: [-0.72, 0.12, -0.3], fov: 50 },
      { eye: [-0.9, 0.56, 2.3], at: [-0.66, 0.12, -0.3], fov: 50 },
      ...([0, 2.4, linear] as const),
    ),
  },
  /** Roller Tube comes in at speed and its tube goes down over the first cone. */
  cone: {
    game: LOST,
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
  'block-one': {
    game: LOST,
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
    game: LOST,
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
    game: LOST,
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
    game: LOST,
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
    game: LOST,
    from: { rule: 'S-TREE', plus: -0.2 },
    seconds: 0.7,
    exposures: 24,
    camera: (_t, _seen, mark) => by(mark, [0.86, 0.48, 0.71], [-0.05, 0.165, 0.14], { fov: 38 }),
  },
  /** In a hurry into the other robot. The film slows down until nearly nothing moves, and the card stays. */
  penalty: {
    game: LOST,
    from: { rule: 'P-HIT', plus: -1.1 },
    seconds: 3.4,
    speed: (t) => 1 - 0.8 * smooth(clamp((t - 1.15) / 0.9, 0, 1)),
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) => {
      const lens = { fov: 50, lens: 0.003 };
      const from = at(mark, [-0.05, 0.42, 1.12], [0, 0.17, 0], lens);
      const to = at(mark, [0.02, 0.36, 0.98], [0.04, 0.17, 0], lens);
      return move(...clear(mark, from, to), 0, 3.4, settle)(t);
    },
  },
  /** The same moment as the referee has seen it: only the spot stays bright. */
  'replay-penalty': {
    game: LOST,
    // The scene ends two seconds after the decision, so the match has to be that far.
    from: { rule: 'P-HIT', plus: 2.5 },
    seconds: 5,
    exposures: 12,
    replay: 'P-HIT',
    display: true,
    css: ONLY_RULING,
    camera: [],
  },
  /** The clock in the hall is at zero, and the other team has more. */
  lost: {
    game: LOST,
    from: { moment: 'end', plus: -0.4 },
    seconds: 2.8,
    labels: false,
    camera: move({ ...BOARD.from, lens: 0.004 }, { ...BOARD.to, lens: 0.004 }, 0, 2.8, linear),
  },

  // What one does about it
  /** A drill: the robot comes home over the bumper, and the best run so far is behind it. */
  drill: {
    game: DRILL,
    // Until just before the result.
    from: { place: 'bumper', nth: 2, plus: -2.2 },
    seconds: 3.4,
    display: true,
    labels: false,
    css: ONLY_NEWS,
    camera: (t, _, mark) =>
      move(
        near(mark, [1.05, 0.52, 1.1], [0.1, 0.2, -0.25], { fov: 46, lens: 0.003 }),
        near(mark, [1.25, 0.6, 1.25], [0, 0.2, 0.3], { fov: 46, lens: 0.003 }),
        ...([0, 3.4, linear] as const),
      )(t),
  },
  /** The match stands still, and the player says who broke which rule. */
  referee: {
    game: JUDGED,
    from: { rule: 'P-CROSS', team: 'red', plus: -0.9 },
    seconds: 4.4,
    exposures: 12,
    judge: [
      [1.2, (room) => room.whistle()],
      [1.9, (room) => room.chooseTeam('red')],
      [2.5, (room) => room.chooseRule('P-CROSS')],
    ],
    display: true,
    css: ONLY_CALLS,
    camera: [],
  },
  /** The strategy lab: three plans, and how many points each of them has at every second. */
  lab: {
    game: { page: 'lab' },
    from: 0,
    seconds: 4.4,
    exposures: 4,
    display: true,
    css: ONLY_CURVES,
    camera: [],
  },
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
  /** Between two matches of a tournament: a new result, and the table changes. */
  tournament: {
    game: { page: 'tournament' },
    from: 0,
    seconds: 4,
    exposures: 8,
    display: true,
    css: LARGE_PAGE,
    camera: [],
  },

  // The last match
  /** A whole match in fast motion. Both robots stay in the picture, from the pieces to the containers. */
  match: {
    game: MATCH,
    from: 24,
    seconds: 2.6,
    speed: () => 50,
    exposures: 12,
    shutter: 0.35,
    labels: false,
    display: true,
    // At this speed the news would come too late to be true.
    css: `${ONLY_NEWS} .banner { visibility: hidden }`,
    camera: move(
      { eye: [0, 2.5, 3.2], at: [0, 0.04, -0.06], fov: 51 },
      { eye: [0, 2.3, 3.12], at: [0, 0.04, -0.06], fov: 51 },
      ...([0, 2.6, linear] as const),
    ),
  },
  /** The last tree lands and wins the match, a few seconds before the end. */
  finish: {
    game: MATCH,
    from: { rule: 'S-TREE', nth: -1, plus: -0.9 },
    seconds: 3.2,
    exposures: 24,
    display: true,
    css: ONLY_NEWS,
    camera: (t, _, mark) => {
      const lens = { fov: 40, focus: mark.tool, lens: 0.003 };
      const from = by(mark, [0.62, 0.36, 0.42], [-0.02, 0.16, 0.08], lens);
      const to = by(mark, [0.55, 0.34, 0.36], [-0.02, 0.12, 0.08], lens);
      return move(from, to, 0, 3.2)(t);
    },
  },
  /** The tree that won, from near. The name of the simulator lies over it. */
  closing: {
    game: MATCH,
    // Half a second after the take before it, or the match is played again from the start.
    from: { rule: 'S-TREE', nth: -1, plus: 2.8 },
    seconds: 3.6,
    // So near and so out of focus, fewer exposures would show as double edges.
    exposures: 32,
    labels: false,
    camera: (t, _, mark) => {
      const lens = { fov: 40, focus: mark.tool, lens: 0.006 };
      const from = by(mark, [0.52, 0.34, 0.34], [-0.03, 0.1, 0.06], lens);
      const to = by(mark, [0.41, 0.31, 0.27], [-0.03, 0.09, 0.05], lens);
      return move(from, to, 0, 3.6, linear)(t);
    },
  },
  /** The same look at the board as after the defeat. */
  joy: {
    game: MATCH,
    from: { moment: 'end', plus: 0.1 },
    seconds: 2.8,
    labels: false,
    camera: move({ ...BOARD.from, lens: 0.004 }, { ...BOARD.to, lens: 0.004 }, 0, 2.8, linear),
  },
};
