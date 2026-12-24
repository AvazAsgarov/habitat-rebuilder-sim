/** The last line of a page: what is about to start, and the button that starts it. */
import { el } from '../../parts/dom';
import { mainButton } from '../../parts/sheet';

export function startRow(onStart: () => void) {
  const title = el('strong', {});
  const text = el('span', {});
  const button = mainButton('Start');
  button.addEventListener('click', onStart);
  return {
    element: el('div', { class: 'start-row' }, el('p', {}, title, text), button),
    /** `beside` is the small print next to the title. */
    show(nextTitle: string | null, nextText: string, beside = '') {
      title.hidden = nextTitle === null;
      title.replaceChildren(nextTitle ?? '', el('small', {}, beside && ` ${beside}`));
      text.textContent = nextText;
    },
  };
}
