/** Which keys build a tree, step by step. */
import type { AssistLevel } from '../../control/types';
import type { PoseName, RobotDefinition } from '../../robots/types';
import { keyFor } from './key-names';

/**
 * With ready positions these are the keys of the recipe. On the hard level the driver moves the arm
 * by hand: up or down to where the ready position would have been, and turns the rollers himself.
 */
export function recipeKeys(robot: RobotDefinition, level: AssistLevel): string[][] {
  if (level !== 'hard') {
    return robot.recipe.map((step) =>
      step.press.map((press) => keyFor(press === 'grip' ? 'grip' : `pose:${press}`)),
    );
  }
  const joint = robot.keys.hand[0].joints[0]!;
  const heightOf = (pose: PoseName): number => robot.poses[pose].joints[joint]!;
  let height = heightOf('carry');
  let closed = false;
  return robot.recipe.map((step) => {
    let rolls = false;
    return step.press.flatMap((press) => {
      const keys: string[] = [];
      if (press === 'grip') {
        closed = !closed;
        keys.push(keyFor('grip'));
      } else {
        const next = heightOf(press);
        if (next !== height) keys.push(keyFor(next > height ? 'arm-up' : 'arm-down'));
        height = next;
        rolls = robot.poses[press].rolls !== undefined;
      }
      if (closed && rolls) keys.push(keyFor('tool-up'));
      return keys;
    });
  });
}
