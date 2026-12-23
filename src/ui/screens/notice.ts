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
  ['Load the page again.', 'Often this is enough.'],
  ['Update your browser.', 'Use a new version of Chrome, Edge or Firefox.'],
  [
    'Turn on hardware acceleration.',
    'Open the browser settings, search for \u201cacceleration\u201d, switch it on and restart the browser.',
  ],
] as const;

export interface ErrorScreen {
  readonly element: HTMLElement;
  show(message: string): void;
  focus(): void;
}

export function createError(): ErrorScreen {
  const message = el('p', { class: 'error-message' });
  const reload = mainButton('Load again');
  reload.addEventListener('click', () => location.reload());
  return {
    element: el(
      'section',
      { class: 'screen error', role: 'alert' },
      sheet(
        'home',
        el('h1', {}, 'The simulator has stopped'),
        message,
        el('h2', {}, 'What you can do'),
        el(
          'ol',
          { class: 'ways-out' },
          ...WAYS_OUT.map(([title, text]) =>
            el('li', {}, el('strong', {}, title), el('span', {}, text)),
          ),
        ),
        reload,
      ),
    ),
    show(text) {
      message.textContent = text;
    },
    focus: () => reload.focus({ preventScroll: true }),
  };
}
