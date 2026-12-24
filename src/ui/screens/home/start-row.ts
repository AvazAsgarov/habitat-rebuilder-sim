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
    show(nextTitle: string | null, nextText: string) {
      title.hidden = nextTitle === null;
      title.textContent = nextTitle;
      text.textContent = nextText;
    },
  };
}
