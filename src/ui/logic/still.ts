/**
 * Where the still picture of the field lies behind the menu until the 3D view is there: so that
 * nothing jumps when the field takes its place.
 */
import { distanceTo, DRUM, IDLE_VIEW, MENU } from '../../render/menu-view';
import type { Covered } from '../../render/types';

/**
 * How `node tools/films/still.mjs` draws it: like the menu in a window of this shape, but with more
 * of the hall around it, because every window cuts off something else. The robot will stand at
 * `spot`, in shares of the picture from the left and the top.
 */
export const STILL = {
  window: 1.87,
  covered: MENU,
  margin: 1.4,
  aspect: 12 / 7,
  spot: [0.645, 0.47],
} as const;

/** The upper left corner of the picture and its height, in pixels of the page. */
export interface StillPlace {
  readonly left: number;
  readonly top: number;
  readonly height: number;
}

const distanceIn = (aspect: number, covered: Covered): number =>
  distanceTo(DRUM, { ...IDLE_VIEW, aspect }, covered);

export function stillPlace(width: number, height: number, covered: Covered): StillPlace {
  const { window, margin, aspect } = STILL;
  const [ownAcross, ownDown] = STILL.spot;
  // The robot will stand in the middle of what the menu leaves free.
  const [across, down] = [(1 + covered.left) / 2, (1 - covered.bottom) / 2];
  const same = (margin * distanceIn(window, STILL.covered)) / distanceIn(width / height, covered);
  // Rather too large than with an empty edge.
  const tall = Math.max(
    height * same,
    height * Math.max(down / ownDown, (1 - down) / (1 - ownDown)),
    (width * Math.max(across / ownAcross, (1 - across) / (1 - ownAcross))) / aspect,
  );
  return {
    left: width * across - tall * aspect * ownAcross,
    top: height * down - tall * ownDown,
    height: tall,
  };
}
