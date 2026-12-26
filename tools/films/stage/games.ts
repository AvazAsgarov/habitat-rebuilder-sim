/** The matches that the films show. */
import type { Game } from './play';

/** One robot from the start line for the loop in which all three build at the same time. */
export const TUBE: Game = { robot: 'roller-tube', seed: 2, seek: { trees: 2, within: 43 } };
export const LIFTER: Game = { robot: 'tree-lifter', seed: 1, seek: { trees: 2, within: 43 } };
export const CLASS_BOT: Game = { robot: 'class-bot-plus', seed: 1, seek: { trees: 1, within: 43 } };

export const DUEL: Game = {
  robot: 'tree-lifter',
  seed: 2,
  seek: { together: 1 },
  foe: { robot: 'roller-tube', skill: 'champion' },
};

/** Two friends at one keyboard. Each of them has a tree already and brings the second one. */
export const FRIENDS: Game = {
  robot: 'roller-tube',
  seed: 5,
  seek: { together: 2 },
  foe: { robot: 'tree-lifter', skill: 'champion', isFriend: true },
};

/**
 * The match of the trailer, from the start to the result. The player takes time between the trees,
 * and the last one decides.
 */
export const MATCH: Game = {
  robot: 'roller-tube',
  seed: 6,
  trees: 6,
  seek: 'late win',
  foe: { robot: 'tree-lifter', skill: 'regular' },
};

/**
 * A first tree at the speed that the simulator suggests to beginners. With the menu before it and a
 * look at the tree the film has to stay under 75 seconds.
 */
export const LESSON: Game = {
  robot: 'class-bot-plus',
  seed: 4,
  pace: 'calm',
  skill: 'teacher',
  mode: 'free-practice',
  seek: { trees: 1, within: 67, twoColours: true },
};

/** Over the bumper, around the turn and back. Somebody who thinks before each turn drove the best run. */
export const DRILL: Game = {
  robot: 'tree-lifter',
  seed: 1,
  mode: 'ramp-run',
  best: { seed: 1, skill: 'teacher' },
};

/** A whole tree goes down beside a finished one. With an even seed the free end is on the right. */
export const PRECISION: Game = { robot: 'tree-lifter', seed: 2, mode: 'precision' };

/** Somebody waits for eight seconds, hurries, and does not look where the bot picks up its blocks. */
export const CRASH: Game = {
  robot: 'roller-tube',
  seed: 3,
  seek: 'a hit',
  foe: { robot: 'tree-lifter', skill: 'champion' },
  keys: [
    [8.2, 8.72, 'forward'],
    [8.72, 9.38, 'right'],
    [9.38, 11.42, 'forward'],
  ],
};

/**
 * Arranged for the film: somebody collects blocks first and wants to build later. The fourth one lies
 * between the others and costs 300 points. In this order the robot hides none of them.
 */
export const STRAYS: Game = {
  robot: 'class-bot-plus',
  seed: 1,
  collects: [
    [-1.4, -1.3],
    [-1.16, -1.36],
    [-0.55, -1.4],
    [-0.9, -1.24],
  ],
};
