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
];

export interface ErrorScreen {
  readonly element: HTMLElement;
  focus(): void;
}

export function createError(): ErrorScreen {
  const reload = mainButton('Load again');
  reload.addEventListener('click', () => location.reload());
  return {
    element: el(
      'section',
      { class: 'screen error', role: 'alert' },
      sheet(
        'home',
        el('h1', {}, 'The simulator has stopped'),
        el('ol', { class: 'ways-out' }, ...WAYS_OUT.map((text) => el('li', {}, text))),
        reload,
      ),
    ),
    focus: () => reload.focus({ preventScroll: true }),
  };
}
