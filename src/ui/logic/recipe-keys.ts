/** Which keys build a tree, step by step. */
import type { AssistLevel } from '../../control/types';
import type { PoseName, RobotDefinition } from '../../robots/types';
import { ALONE, type KeySigns } from './key-names';

/** Keys that go down together; nearly always it is just one. */
export type Press = readonly string[];

/**
 * With ready positions these are the keys of the recipe. On the hard level the driver moves the arm
 * by hand: up or down to where the ready position would have been, and turns the rollers himself.
 */
export function recipeKeys(
  robot: RobotDefinition,
  level: AssistLevel,
  { of: keyFor }: KeySigns = ALONE,
): Press[][] {
  if (level !== 'hard') {
    return robot.recipe.map((step) =>
      step.press.map((press) => [keyFor(press === 'grip' ? 'grip' : `pose:${press}`)]),
    );
  }
  const joint = robot.keys.hand[0].joints[0]!;
  const heightOf = (pose: PoseName): number => robot.poses[pose].joints[joint]!;
  const rolls = keyFor('tool-up');
  let height = heightOf('carry');
  let closed = false;
  return robot.recipe.map((step) => {
    let pulling = false;
    return step.press.flatMap((press): Press[] => {
      if (press === 'grip') {
        closed = !closed;
        // Closed around a piece, the rollers can pull it in.
        return closed && pulling ? [[keyFor('grip')], [rolls]] : [[keyFor('grip')]];
      }
      const next = heightOf(press);
      const move = keyFor(next > height ? 'arm-up' : 'arm-down');
      height = next;
      pulling = robot.poses[press].rolls !== undefined;
      // Closed rollers must turn on the way down already, or they only push on the piece.
      return [closed && pulling ? [rolls, move] : [move]];
    });
  });
}
