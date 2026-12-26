export interface Device {
  /** The finger is the main way to point at things. */
  readonly isCoarse: boolean;
  /** Something that points exactly is there too: a mouse, a touchpad, a pen. */
  readonly hasFine: boolean;
  /** The shorter side of the window in CSS pixels. */
  readonly shortSide: number;
}

/** Phones with a pen say that they have a mouse. No tablet with a touchpad is so small. */
const PHONE = 600;

/**
 * Whether nobody can drive here. A browser does not say whether there is a keyboard, but whoever has
 * a touchpad or a mouse nearly always has one too. Whoever presses a key all the same gets the game.
 */
export const isTouchOnly = ({ isCoarse, hasFine, shortSide }: Device): boolean =>
  isCoarse && (!hasFine || shortSide < PHONE);

/** The keys of a real keyboard, and not the ones for the volume on the side of a phone. */
export const isKeyboard = (code: string): boolean =>
  /^(Key|Digit|Arrow|Space|Enter|Tab|Shift)/.test(code);
