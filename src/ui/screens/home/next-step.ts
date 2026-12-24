/** What to do next on the learning path, on the main button, and all its trees as the way there. */
import type { Step } from '../../../progress';
import type { Offer } from '../../logic/path-words';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { mainButton } from '../../parts/sheet';
import { skillTree } from '../../parts/skill-tree';

export function createNextStep(go: (offer: Offer) => void, openPath: () => void) {
  const about = el('small', {});
  const title = el('strong', {});
  const button = mainButton(el('span', { class: 'offer' }, about, ' ', title, icon('enter')));
  let offer: Offer | null = null;
  button.addEventListener('click', () => offer && go(offer));

  const trees = el('span', { class: 'forest', 'aria-hidden': 'true' });
  const path = el('button', { type: 'button', class: 'page-link path-link' }, trees);
  path.append('Path', icon('right'));
  path.addEventListener('click', openPath);

  return {
    element: el('div', { class: 'next' }, button, path),
    show(next: Offer, steps: readonly Step[]) {
      offer = next;
      about.textContent = next.about;
      title.textContent = next.title;
      const at = steps.findIndex(({ isDone }) => !isDone);
      trees.replaceChildren(
        ...steps.map(({ share }, index) => {
          const tree = skillTree(share);
          tree.classList.toggle('is-next', index === at);
          return tree;
        }),
      );
      const done = steps.filter(({ isDone }) => isDone).length;
      path.setAttribute('aria-label', `Path, ${done} of ${steps.length} skills`);
    },
    go: () => offer && go(offer),
    focus: () => button.focus({ preventScroll: true }),
  };
}
