/** One line of help for a slow computer. There is only this one, so there are never two. */
import type { SpeedHelp } from '../types';
import { el } from './dom';

const WORDS: Record<SpeedHelp, string> = {
  'no-card':
    'Your browser does not use the graphics card. Turn on \u201chardware acceleration\u201d in its settings.',
  // The clock counts what was played, so a slow computer costs nobody a second.
  'slow-motion':
    'Slow motion! The clock slows too, so you lose no time. Fewer pictures now. Close other tabs.',
  'fewer-pictures':
    'Slow? You see fewer pictures now, so that the match keeps up. Close other tabs.',
  slow: 'Slow? Close other tabs, plug in the charger, or pause and lower the quality.',
  'slow-at-lowest': 'Slow? Close other tabs and plug in the charger.',
};

export function createSpeedLine() {
  const element = el('p', { class: 'plate speed-line', role: 'status' });
  const show = (help: SpeedHelp | null): void => {
    element.hidden = help === null;
    element.textContent = help && WORDS[help];
  };
  show(null);
  return { element, show };
}
