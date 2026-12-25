/** When a repair is worth its price. The bot and the match display judge alike. */
import { lameSides } from '../sim/robot/chains';
import type { Breakable } from '../sim/types';

/** With less time left, in seconds, the robot no longer earns what a rescue costs. */
export const LAST_RESCUE = 25;

/**
 * As long as each side has a chain, a match goes as well as with a whole robot. Without the hand, or
 * without both chains of a side, nothing more gets built. Measured, see docs/design/physics-notes.md.
 */
export const needsRepair = (broken: readonly Breakable[]): boolean =>
  broken.includes('hand') || lameSides(broken).length > 0;
