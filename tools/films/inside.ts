/** Finds words and keys that the edge of the picture cuts off, in a take and in a finished film. */

/** The beginning of the message, so that whoever films knows that filming on makes no sense. */
export const CUT_OFF = 'The picture cuts something off';

/**
 * A look at the page returns the first word or key that has been outside for a third of a second. What
 * only slides in or out is not meant. `data-margin="0.04"` on a parent asks for so much room, as a
 * share of the width, on both sides.
 *
 * It is handed to another page as text, so it uses nothing from outside.
 */
export function watcher(): (seconds: number) => string | null {
  const LONG = 0.3;
  const since = new WeakMap<Element, number>();
  const sideOf = (box: DOMRect, room: number): string | null => {
    if (box.left < room - 1) return 'on the left';
    if (box.right > innerWidth - room + 1) return 'on the right';
    if (box.top < -1) return 'at the top';
    return box.bottom > innerHeight + 1 ? 'at the bottom' : null;
  };
  /** Closed by a parent that is smaller than its words, or that has not opened yet. */
  const isClosed = (element: Element, box: DOMRect): boolean => {
    for (let parent: Element | null = element; parent; parent = parent.parentElement) {
      const { clipPath, overflowX } = getComputedStyle(parent);
      if (/^inset\(.*(100|50)%/.test(clipPath)) return true;
      if (overflowX === 'visible') continue;
      const { left, right, top, bottom } = parent.getBoundingClientRect();
      const wide = Math.min(right, box.right) - Math.max(left, box.left);
      const high = Math.min(bottom, box.bottom) - Math.max(top, box.top);
      const isWindow = left <= 0 || top <= 0 || right >= innerWidth || bottom >= innerHeight;
      if (right - left <= 1 || (!isWindow && (wide <= 1 || high <= 1))) return true;
    }
    return false;
  };
  return (seconds) => {
    for (const element of document.body.querySelectorAll('*')) {
      const isKey = element.matches('kbd');
      const hasWords = [...element.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
      if (!isKey && !hasWords) continue;
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const words = document.createRange();
      words.selectNodeContents(element);
      const box = (isKey ? element : words).getBoundingClientRect();
      const room = Number(element.closest('[data-margin]')?.getAttribute('data-margin') ?? 0);
      const side = sideOf(box, room * innerWidth);
      if (!side || box.width === 0 || isClosed(element, box)) {
        since.delete(element);
        continue;
      }
      if (!since.has(element)) since.set(element, seconds);
      if (seconds - since.get(element)! < LONG) continue;
      return `"${element.textContent!.trim().slice(0, 60)}" ${side}`;
    }
    return null;
  };
}
