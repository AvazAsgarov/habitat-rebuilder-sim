/** The matches that the films show. */
import type { Game } from './play';

/** One robot from the start line for the loop in which all three build at the same time. */
export const TUBE: Game = { robot: 'roller-tube', seed: 1, seek: { trees: 2, within: 43 } };
export const LIFTER: Game = { robot: 'tree-lifter', seed: 1, seek: { trees: 2, within: 43 } };
export const CLASS_BOT: Game = { robot: 'class-bot-plus', seed: 1, seek: { trees: 1, within: 43 } };

export const DUEL: Game = {
  robot: 'tree-lifter',
  seed: 1,
  seek: 'first trees together',
  foe: { robot: 'roller-tube', skill: 'champion' },
};

/**
 * The match of the trailer, from the start to the result. The player takes time between the trees,
 * and the last one decides.
 */
export const MATCH: Game = {
  robot: 'roller-tube',
  seed: 1,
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
  seed: 1,
  pace: 'calm',
  skill: 'teacher',
  mode: 'free-practice',
  seek: { trees: 1, within: 67 },
};

/** Somebody hurries through the nursery and does not look where the bot stands. */
export const CRASH: Game = {
  robot: 'roller-tube',
  seed: 1,
  seek: 'a hit',
  foe: { robot: 'tree-lifter', skill: 'champion' },
  keys: [
    [0.2, 0.72, 'forward'],
    [0.72, 1.38, 'right'],
    [1.38, 3.42, 'forward'],
  ],
};
