/** Mouse, touch pad and fingers on the picture: a drag turns it, the wheel or two fingers zoom. */

export interface PointerActions {
  /** Pixels to the right and down. The drag began this far from the left edge. */
  turn(right: number, down: number, from: number): void;
  /** Below 1 comes nearer, towards this point of the picture. */
  zoom(factor: number, x: number, y: number): void;
  /** Two quick clicks, this far from the left edge. */
  letGo(at: number): void;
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

/** A touch pad rolls on by itself. Its reports come closer together than this, in milliseconds. */
const ROLL = 150;
/** A click that slips by a few pixels is still a click. */
const SLIP = 5;

interface Finger {
  readonly from: number;
  x: number;
  y: number;
  isDragging: boolean;
}

/** Returns a function that ends every drag, for a moment when the picture is no longer in the hand. */
export function followPointer(canvas: HTMLElement, actions: PointerActions): () => void {
  const down = new Map<number, Finger>();
  let rolledAt = -Infinity;
  /** The rest of a roll that began before the picture was dropped. */
  let isRest = false;
  const release = (id: number): void => {
    down.delete(id);
    if (![...down.values()].some(({ isDragging }) => isDragging))
      canvas.classList.remove('is-held');
  };
  canvas.addEventListener('pointerdown', ({ pointerId, clientX: x, clientY: y }) => {
    down.set(pointerId, { from: x, x, y, isDragging: false });
    canvas.setPointerCapture(pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const finger = down.get(event.pointerId);
    if (!finger) return;
    // The button came up where nobody could see it, such as in another window.
    if (event.buttons === 0) return release(event.pointerId);
    const { x, y } = finger;
    const [right, below] = [event.clientX - x, event.clientY - y];
    const other = [...down].find(([id]) => id !== event.pointerId)?.[1];
    if (!finger.isDragging && !other && Math.hypot(right, below) < SLIP) return;
    Object.assign(finger, { x: event.clientX, y: event.clientY, isDragging: true });
    canvas.classList.add('is-held');
    if (!other) return actions.turn(right, below, finger.from);
    const before = Math.hypot(x - other.x, y - other.y);
    const after = Math.hypot(finger.x - other.x, finger.y - other.y);
    if (before > 0 && after > 0) {
      actions.zoom(before / after, (finger.x + other.x) / 2, (finger.y + other.y) / 2);
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(type, ({ pointerId }) => release(pointerId));
  }
  canvas.addEventListener('dblclick', ({ clientX }) => actions.letGo(clientX));
  // Any mouse button may drag, so the right one must not open a menu.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      isRest &&= event.timeStamp - rolledAt < ROLL;
      rolledAt = event.timeStamp;
      if (isRest || event.deltaY === 0) return;
      const factor = wheelFactor(event.deltaY, event.deltaMode, event.ctrlKey);
      actions.zoom(factor, event.clientX, event.clientY);
    },
    { passive: false },
  );
  return () => {
    isRest = true;
    [...down.keys()].forEach(release);
  };
}
