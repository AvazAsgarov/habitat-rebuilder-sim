/** Mouse, touch pad and fingers on the picture: a drag turns it, the wheel or two fingers zoom. */

export interface PointerActions {
  /** Pixels to the right and down. */
  turn(right: number, down: number): void;
  /** Below 1 comes nearer, towards this point of the picture. */
  zoom(factor: number, x: number, y: number): void;
  /** Two quick clicks. */
  letGo(): void;
}

/** One click of a mouse wheel changes the distance by this factor. */
const NOTCH = 1.14;
/** Pixels that a wheel reports for one click, and for one line. */
const PIXELS = 100;
const LINE = 33;

/** A wheel moves in big steps, a touch pad in tiny ones. Both feel the same. */
export function wheelFactor(delta: number, mode: number, isPinch: boolean): number {
  const pixels = mode === WheelEvent.DOM_DELTA_PIXEL ? delta : delta * LINE;
  const notches = (pixels / PIXELS) * (isPinch ? 5 : 1);
  return NOTCH ** Math.max(-3, Math.min(3, notches));
}

export function followPointer(canvas: HTMLElement, actions: PointerActions): void {
  const down = new Map<number, { x: number; y: number }>();
  canvas.addEventListener('pointerdown', (event) => {
    down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-held');
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = down.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...down].find(([id]) => id !== event.pointerId)?.[1];
    down.set(event.pointerId, now);
    if (!other) return actions.turn(now.x - last.x, now.y - last.y);
    const before = Math.hypot(last.x - other.x, last.y - other.y);
    const after = Math.hypot(now.x - other.x, now.y - other.y);
    if (before > 0 && after > 0) {
      actions.zoom(before / after, (now.x + other.x) / 2, (now.y + other.y) / 2);
    }
  });
  const release = (event: PointerEvent): void => {
    down.delete(event.pointerId);
    if (down.size === 0) canvas.classList.remove('is-held');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('dblclick', () => actions.letGo());
  // Any mouse button may drag, so the right one must not open a menu.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const factor = wheelFactor(event.deltaY, event.deltaMode, event.ctrlKey);
      actions.zoom(factor, event.clientX, event.clientY);
    },
    { passive: false },
  );
}
