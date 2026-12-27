/** The still picture of the field behind the menu. The 3D view covers it as soon as it is there. */
import type { Covered } from '../../render/types';
import type { Team } from '../../spec/field';
import { stillPlace } from '../logic/still';

// It lies below the 3D view, so it is not a part of the menu but stands in index.html.
const picture = (): HTMLElement | null => document.getElementById('still');

/** `side` is where the robot will stand. */
export function showStill(side: Team): void {
  const still = picture();
  if (still) still.dataset.side = side;
}

export function placeStill(covered: Covered): void {
  const still = picture();
  if (!still) return;
  const { left, top, height } = stillPlace(window.innerWidth, window.innerHeight, covered);
  still.style.backgroundPosition = `${left}px ${top}px`;
  still.style.backgroundSize = `auto ${height}px`;
}
