/** Two quiet screens: loading, and an error with a way out. */
import { el } from '../parts/dom';
import { mainButton, sheet } from '../parts/sheet';

export const createLoading = (): HTMLElement =>
  el(
    'section',
    { class: 'screen loading', role: 'status' },
    el(
      'div',
      { class: 'loading-plate' },
      el('p', {}, 'Setting up the field'),
      el('div', { class: 'loading-tape', 'aria-hidden': 'true' }, el('i', {})),
    ),
  );

const WAYS_OUT = [
  'Load the page again.',
  'Update your browser.',
  'Turn on \u201chardware acceleration\u201d in the browser settings.',
  'Try another browser. One of them may draw without a graphics card.',
];

export interface ErrorScreen {
  readonly element: HTMLElement;
  show(what: 'physics' | 'view'): void;
}

export function createError(): ErrorScreen {
  const reload = mainButton('Load again');
  reload.addEventListener('click', () => location.reload());
  const title = el('h1');
  return {
    element: el(
      'section',
      { class: 'screen error', role: 'alert' },
      sheet(
        'home',
        title,
        el('ol', { class: 'ways-out' }, ...WAYS_OUT.map((text) => el('li', {}, text))),
        reload,
      ),
    ),
    show(what) {
      title.textContent =
        what === 'view' ? 'The 3D view could not start' : 'The simulator has stopped';
      reload.focus({ preventScroll: true });
    },
  };
}
