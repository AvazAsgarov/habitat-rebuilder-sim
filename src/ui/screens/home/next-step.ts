/** What to do next on the learning path, on the main button, and all its trees as the way there. */
import type { Step } from '../../../progress';
import type { Offer } from '../../logic/path-words';
import { button } from '../../parts/button';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { offerLabel } from '../../parts/offer';
import { mainButton } from '../../parts/sheet';
import { skillTree } from '../../parts/skill-tree';

export function createNextStep(go: (offer: Offer) => void, openPath: () => void) {
  const main = mainButton('');
  const words = main.querySelector('.lid')!;
  let offer: Offer | null = null;
  main.addEventListener('click', () => offer && go(offer));

  const trees = el('span', { class: 'forest', 'aria-hidden': 'true' });
  /** What they show. To draw them anew after every click would make the click slow. */
  let drawn = '';
  const path = button('page-link path-link', openPath, trees, 'Path', icon('right'));

  return {
    element: el('div', { class: 'next' }, main, path),
    show(next: Offer, steps: readonly Step[]) {
      offer = next;
      words.replaceChildren(offerLabel(next));
      const at = steps.findIndex(({ isDone }) => !isDone);
      const shares = steps.map(({ share }) => share);
      const wanted = JSON.stringify([at, shares]);
      if (wanted !== drawn) {
        trees.replaceChildren(...shares.map(skillTree));
        trees.children[at]?.classList.add('is-next');
        drawn = wanted;
      }
      const done = steps.filter(({ isDone }) => isDone).length;
      path.setAttribute('aria-label', `Path, ${done} of ${steps.length} skills`);
    },
    go: () => offer && go(offer),
    focus: () => main.focus({ preventScroll: true }),
  };
}
