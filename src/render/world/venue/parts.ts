/** The parts of the hall, what they cost, and which of them a picture has time for. */
export interface HallPart {
  readonly id: 'ring' | 'watchers' | 'pits' | 'crews' | 'steps' | 'sitters';
  /**
   * Milliseconds of the graphics chip for each picture: the most that was measured from any camera
   * at high quality, see docs/design/physics-notes.md. Two halves cost as much as one picture.
   */
  readonly ms: number;
}

/** The most important ones first. */
export const PARTS: readonly HallPart[] = [
  { id: 'ring', ms: 0.22 },
  { id: 'watchers', ms: 0.5 },
  { id: 'pits', ms: 0.24 },
  { id: 'crews', ms: 0.21 },
  { id: 'steps', ms: 0.23 },
  { id: 'sitters', ms: 0.1 },
];

/** Takes the parts in their order for as long as there is time for the next one. */
export function partsFor(budget: number): readonly HallPart[] {
  let left = budget;
  const end = PARTS.findIndex(({ ms }) => (left -= ms) < -1e-9);
  return end < 0 ? PARTS : PARTS.slice(0, end);
}
