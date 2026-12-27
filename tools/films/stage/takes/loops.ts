/** The loops of the README and of the documents. */
import { LIFT } from '../../../../src/robots/lift';
import { linear, move, track, type Shot } from '../camera';
import { CLASS_BOT, DRILL, DUEL, FRIENDS, LIFTER, PRECISION, STRAYS, TUBE } from '../games';
import { ONLY_NEWS, ONLY_RULING } from '../looks';
import type { Game } from '../play';
import type { Take } from '../take';
import { inShow } from '../views';

/** One robot from the start line, seen from above its half of the field, about six times as fast. */
const building = (game: Game): Take => ({
  game,
  from: 0.1,
  seconds: 7.2,
  speed: () => 6.2,
  exposures: 12,
  camera: () => ({ eye: [-0.98, 3.1, 2.56], at: [-0.98, 0, 0], fov: 47 }),
});

export const LOOP_TAKES: Readonly<Record<string, Take>> = {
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
    from: { moment: 'step', plus: -0.4 },
    // Until just before the page with the result.
    seconds: { moment: 'end', plus: -0.1 },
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
    camera: move(
      { eye: [0, 0.44, 0.72], at: [0, 0.27, -1.4], fov: 50 },
      { eye: [0, 0.42, 0.55], at: [0, 0.27, -1.4], fov: 50 },
      ...([0, 4.4, linear] as const),
    ),
  },
  /** The same trees with the whole hall behind them, for a still picture. */
  hall: {
    game: DUEL,
    from: { rule: 'S-TREE', plus: 0.3 },
    seconds: 1.8,
    display: true,
    labels: false,
    css: ONLY_NEWS,
    camera: () => ({ eye: [0.1, 0.5, 1.95], at: [0.1, 0.42, -1.6], fov: 50 }),
  },
  /** The page Path, for a still picture. */
  path: {
    game: { page: 'path' },
    from: 0,
    seconds: 1,
    exposures: 4,
    display: true,
    css: ':root { font-size: 24px }',
    camera: [],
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
};
