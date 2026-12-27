/**
 * How large the robot behind the menu is, and where. Pure numbers without a camera: the page itself
 * needs them too, for the still picture that it shows until the field is there.
 */
import { degrees } from '../spec/units';
import type { Covered } from './types';

/** The camera behind the menu looks down on the robot a little. */
export const IDLE_VIEW = { fov: degrees(32), pitch: degrees(15) } as const;
/** A drum around everything that the largest robot reaches while it turns and lifts. */
export const DRUM = { radius: 0.385, height: 0.475 } as const;
/** No robot fills the edges of the drum, so the picture may cut them off a little. */
const DRUM_FILLS = 1.13;

/** What the menu usually covers: a panel at the left and a name plate with arrows below the robot. */
export const MENU: Covered = { left: 0.46, bottom: 0.14 };
/** In a narrow window, up to this many pixels, the panel is nearly as wide and has no plate. */
export const NARROW_MENU: Covered & { readonly width: number } = {
  width: 860,
  left: 0.79,
  bottom: 0,
};

/** From how far away a drum fills what a page leaves free, for a camera that looks down on it. */
export function distanceTo(
  drum: { readonly radius: number; readonly height: number },
  view: { readonly fov: number; readonly pitch: number; readonly aspect: number },
  { left, bottom }: Covered,
): number {
  const { radius, height } = drum;
  // At a distance of one metre the picture is this large.
  const tall = 2 * Math.tan(view.fov / 2);
  const wide = tall * view.aspect;
  const [cos, sin] = [Math.cos(view.pitch), Math.sin(view.pitch)];
  const across = (2 * radius) / (wide * (1 - left));
  const upright = (height * cos + 2 * radius * sin) / (tall * (1 - bottom));
  return Math.max(across, upright) / DRUM_FILLS + radius * cos;
}
