/** How to build one tree with a robot: every step with the keys to press, in order. */
import type { AssistLevel } from '../../control/types';
import type { RobotDefinition } from '../../robots/types';
import { aiming } from '../logic/aiming';
import { ALONE, inWords, type KeySigns } from '../logic/key-names';
import { PACE_NAMES } from '../logic/names';
import { recipeKeys } from '../logic/recipe-keys';
import { el } from './dom';
import { icon } from './icons';
import { keysInOrder } from './keycaps';

export function treeRecipe(
  robot: RobotDefinition,
  level: AssistLevel,
  signs: KeySigns = ALONE,
): HTMLElement {
  const keys = recipeKeys(robot, level, signs);
  const { intro, steps } = aiming(robot, level, signs);
  const slowly = `On the way hold ${inWords(signs.of('slow'))} over the bumper, or the tree falls out. At ${PACE_NAMES.calm} speed you do not need it.`;
  return el(
    'div',
    { class: 'recipe' },
    el('p', {}, intro),
    el(
      'ol',
      {},
      ...robot.recipe.map(({ over, text, slowOverBumper }, index) => {
        const aim = steps[index];
        return el(
          'li',
          {},
          el(
            'div',
            {},
            el('strong', {}, icon(over), text),
            keysInOrder(keys[index]!),
            slowOverBumper ? el('span', { class: 'recipe-aim' }, slowly) : null,
            aim ? el('span', { class: 'recipe-aim' }, `${aim.place}. ${aim.height}.`) : null,
          ),
        );
      }),
    ),
  );
}
