/** When a picture for two people is wide enough. */

/** In pixels. Narrower halves have no room for a robot between the plates of the display. */
export const LEAST_WIDTH = 900;

export const TOO_NARROW = 'Two halves need a wider window.';

export const fitsTwo = (width: number): boolean => width >= LEAST_WIDTH;
