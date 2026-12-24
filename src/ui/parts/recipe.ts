/** How to build one tree with a robot: every step with the keys to press, in order. */
import type { AssistLevel } from '../../control/types';
import type { RobotDefinition } from '../../robots/types';
import { aiming } from '../logic/aiming';
import { keyFor } from '../logic/key-names';
import { recipeKeys, type Press } from '../logic/recipe-keys';
import { el } from './dom';
import { icon } from './icons';
import { keycap } from './keycaps';

/** An arrow means one after the other, a plus means together. */
const inOrder = (presses: readonly Press[]): HTMLElement =>
  el(
    'span',
    { class: 'keys in-order' },
    ...presses.flatMap((keys, index) => [
      index === 0 ? null : icon('right'),
      ...keys.flatMap((key, at) => [at === 0 ? null : '+', keycap(key)]),
    ]),
  );

export function treeRecipe(robot: RobotDefinition, level: AssistLevel): HTMLElement {
  const keys = recipeKeys(robot, level);
  const { intro, steps } = aiming(robot, level);
  const rolls = keyFor('tool-up');
  const rolling = level === 'hard' && keys.flat().some((press) => press.includes(rolls));
  return el(
    'div',
    { class: 'recipe' },
    el('p', {}, intro, rolling ? ` Keep ${rolls} down until the piece is inside.` : null),
    el(
      'ol',
      {},
      ...robot.recipe.map(({ over, text }, index) => {
        const { place, height } = steps[index]!;
        return el(
          'li',
          {},
          el(
            'div',
            {},
            el('span', { class: 'recipe-place' }, icon(over), place),
            el('strong', {}, text),
            height && el('span', { class: 'recipe-height' }, height),
            inOrder(keys[index]!),
          ),
        );
      }),
    ),
  );
}
