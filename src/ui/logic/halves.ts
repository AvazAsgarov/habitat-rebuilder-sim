/** When a picture for two people is wide enough. */

/** In pixels. Narrower halves have no room for a robot between the plates of the display. */
export const LEAST_WIDTH = 900;

export const TOO_NARROW = 'Make the window wider, or zoom out with Ctrl and minus.';

export const fitsTwo = (width: number): boolean => width >= LEAST_WIDTH;
