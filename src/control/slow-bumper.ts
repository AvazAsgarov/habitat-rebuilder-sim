/** When a driver holds the slow key over the bumper. People read it, automatic drivers do it. */
import type { RobotDefinition } from '../robots/types';
import type { Pace } from './types';

/**
 * A whole tree can tip out of some claws on the bumper. The recipe of the robot says so. At calm
 * speed the robot is slow enough without the key.
 */
export const needsSlowKey = (
  { recipe, capacity }: RobotDefinition,
  carrying: number,
  pace: Pace,
): boolean =>
  pace !== 'calm' && carrying >= capacity && recipe.some(({ slowOverBumper }) => slowOverBumper);
