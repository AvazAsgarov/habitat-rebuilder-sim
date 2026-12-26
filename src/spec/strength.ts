/**
 * How hard a hit a robot from the kit takes. A hit is measured by how suddenly the push of what it
 * met changes the speed of the whole robot: m/s within the time below. All limits are estimates;
 * docs/design/physics-notes.md says where they come from.
 */
export const HIT = {
  /** Aluminium and foam give way for about this long, s. Pushes inside it count as one. */
  window: 0.025,
  /** Pushes that follow a hit sooner than this belong to it, s: a robot bounces, or scrapes along. */
  rest: 1,
  /**
   * From `hard` on it is a warning, from `harm` on something breaks. The hand's 1.4 is chosen for one
   * rule: at calm speed a touch breaks nothing, at full speed a hand that sticks out can break.
   */
  drivetrain: { hard: 0.75, harm: 1 },
  mechanism: { hard: 0.5, harm: 1.4 },
} as const;
