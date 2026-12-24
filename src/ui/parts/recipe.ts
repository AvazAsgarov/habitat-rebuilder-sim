/** How to build one tree with a robot: every step with the keys to press, in order. */
import type { AssistLevel } from '../../control/types';
import type { RobotDefinition, TreeStep } from '../../robots/types';
import { recipeKeys } from '../logic/recipe-keys';
import { el } from './dom';
import { icon } from './icons';
import { keycap } from './keycaps';

const PLACES: Record<TreeStep['over'], string> = {
  block: 'Stop over a block',
  cone: 'Stop over a cone',
  container: 'Stop over a container',
};

/** Keycaps with an arrow between them: one after the other, not together. */
const inOrder = (keys: readonly string[]): HTMLElement =>
  el(
    'span',
    { class: 'keys in-order' },
    ...keys.flatMap((key, index) => (index === 0 ? [keycap(key)] : [icon('right'), keycap(key)])),
  );

export function treeRecipe(robot: RobotDefinition, level: AssistLevel): HTMLElement {
  const keys = recipeKeys(robot, level);
  return el(
    'div',
    { class: 'recipe' },
    el(
      'p',
      {},
      level === 'hard'
        ? 'You chose Hard: hold the keys that move the lift or the arm, and stop at the right height.'
        : 'Press the keys one after the other. Wait each time until the robot has finished moving.',
    ),
    el(
      'ol',
      {},
      ...robot.recipe.map((step, index) =>
        el(
          'li',
          {},
          el(
            'div',
            {},
            el('span', { class: 'recipe-place' }, icon(step.over), PLACES[step.over]),
            el('strong', {}, step.text),
          ),
          inOrder(keys[index]!),
        ),
      ),
    ),
  );
}
