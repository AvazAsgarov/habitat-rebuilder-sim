/** Four containers with their trees, small enough for a scoreboard. */
import { formatCount } from '../logic/format';
import { NO_TREES, type Heights } from '../logic/trees';
import { el, onChange, reducedMotion, svg } from './dom';

/** From the bottom up: two blocks and a cone, on a grid of 10 by 16. */
const PIECES = ['M1 11.5h8V16H1z', 'M1 6.5h8V11H1z', 'M5 0 8 6H2z'];

export function createTreeRow() {
  const trees = NO_TREES.map((places) =>
    places.map(() =>
      svg(
        `<svg class="little-tree" viewBox="0 0 10 16">${PIECES.map((path) => `<path d="${path}"/>`).join('')}</svg>`,
      ),
    ),
  );
  const element = el(
    'span',
    { class: 'tree-row', role: 'img' },
    ...trees.map((places) => el('i', { class: 'little-container' }, ...places)),
  );
  let shown: readonly Heights[] = NO_TREES;

  const draw = onChange((key: string) => {
    const next = key.split('|').map((heights) => heights.split(',').map(Number));
    const finished = next.flat().filter((height) => height === PIECES.length).length;
    element.setAttribute('aria-label', formatCount(finished, 'finished tree'));
    next.forEach((places, container) =>
      places.forEach((height, place) => {
        const tree = trees[container]![place]!;
        const before = shown[container]![place]!;
        if (height === before) return;
        tree.classList.toggle('is-finished', height === PIECES.length);
        [...tree.children].forEach((piece, level) => {
          piece.classList.toggle('is-there', level < height);
          if (level >= before && level < height && !reducedMotion()) drop(piece);
        });
      }),
    );
    shown = next;
  });

  return {
    element,
    show: (heights: readonly Heights[]) => draw(heights.join('|')),
  };
}

/** A new piece lands on the stack. */
const drop = (piece: Element): Animation =>
  piece.animate(
    [
      { transform: 'translateY(-6px)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 300, easing: 'cubic-bezier(0.3, 0, 0.4, 1.4)' },
  );
