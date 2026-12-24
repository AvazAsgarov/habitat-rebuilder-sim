/** Friction and bounce. Sources: docs/competition/materials.md. */

export type Material =
  'foam' | 'mat' | 'rubber' | 'lid' | 'plastic' | 'aluminium' | 'wheel' | 'pad' | 'chain';

export interface Friction {
  readonly static: number;
  readonly sliding: number;
}

const FRICTION: Partial<Record<`${Material}|${Material}`, Friction>> = {
  'foam|foam': { static: 0.8, sliding: 0.65 },
  'foam|plastic': { static: 0.48, sliding: 0.35 },
  'foam|lid': { static: 0.65, sliding: 0.4 },
  'foam|mat': { static: 0.7, sliding: 0.55 },
  'foam|rubber': { static: 0.9, sliding: 0.7 },
  'foam|aluminium': { static: 0.42, sliding: 0.35 },
  'foam|wheel': { static: 0.8, sliding: 0.65 },
  // Soft silicone or rubber pads on the claw (estimate).
  'foam|pad': { static: 0.9, sliding: 0.75 },
  // A chain and its axle run along with the wheel, so they carry foam on instead of braking on it.
  'foam|chain': { static: 0.05, sliding: 0.05 },
  'wheel|mat': { static: 0.9, sliding: 0.75 },
  'wheel|rubber': { static: 1.0, sliding: 0.8 },
  'wheel|lid': { static: 0.7, sliding: 0.55 },
};

const FALLBACK: Friction = { static: 0.4, sliding: 0.3 };

export const frictionBetween = (a: Material, b: Material): Friction =>
  FRICTION[`${a}|${b}`] ?? FRICTION[`${b}|${a}`] ?? FALLBACK;

export const FOAM_RESTITUTION = 0.35;

/** How the white foam of the pieces gives way. The heavier foam of a cone is stronger. */
export const FOAM = {
  /** `strength`: pressure that crushes it, Pa. `keeps`: the share of a dent that stays. */
  block: { strength: 90_000, keeps: 0.3 },
  cone: { strength: 180_000, keeps: 0.45 },
} as const;
