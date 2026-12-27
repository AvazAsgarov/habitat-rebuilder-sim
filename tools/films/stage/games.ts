/** The matches that the films show. */
import { dayAfter } from './day';
import type { Game } from './play';

/** One robot from the start line for the loop in which all three build at the same time. */
export const TUBE: Game = { robot: 'roller-tube', seed: 2, seek: { trees: 2, within: 43 } };
export const LIFTER: Game = { robot: 'tree-lifter', seed: 2, seek: { trees: 2, within: 43 } };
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
 * The first match of the trailer. After its first tree the player is in a hurry and runs into the other
 * robot, once. Without these points the match would not be lost.
 */
export const LOST: Game = {
  robot: 'roller-tube',
  seed: 15,
  slip: { rule: 'P-HIT', after: 1 },
  seek: { lostThrough: 'P-HIT', twoColours: true },
  // The same as the rival of the last match, so that it is a second meeting.
  foe: { robot: 'tree-lifter', skill: 'regular' },
};

/**
 * The last match of the trailer, and the last one of its tournament. The player takes time between the
 * trees, and the last one decides.
 */
export const MATCH: Game = {
  robot: 'roller-tube',
  seed: 6,
  trees: 6,
  seek: 'late win',
  round: { number: 5, rival: dayAfter(4).rounds[4]!.rival },
};

/** The second match to judge: a Roller Tube, and a rival that does not care about borders. */
export const JUDGED: Game = { robot: 'roller-tube', seed: 0, judged: 2 };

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
  skill: 'expert',
  best: { seed: 1, skill: 'teacher' },
};
/** The same drill for the trailer, with the robot that has lost its first match there. */
export const TRAINING: Game = { ...DRILL, robot: 'roller-tube' };

/** A whole tree goes down beside a finished one. With an even seed the free end is on the right. */
export const PRECISION: Game = { robot: 'tree-lifter', seed: 2, mode: 'precision' };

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
