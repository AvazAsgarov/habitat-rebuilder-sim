/** The parts of the hall, what they cost, and which of them a picture has time for. */
import type { HallKind } from '../../../modes/types';

export interface HallPart {
  readonly id: 'ring' | 'watchers' | 'pits' | 'crews' | 'steps' | 'sitters';
  /**
   * Milliseconds of the graphics chip for each picture: the most that was measured from any camera,
   * see docs/design/physics-notes.md.
   */
  readonly ms: number;
}

/** The most important ones first. */
export const PARTS: readonly HallPart[] = [
  { id: 'ring', ms: 0.2 },
  { id: 'watchers', ms: 0.35 },
  { id: 'pits', ms: 0.2 },
  { id: 'crews', ms: 0.2 },
  { id: 'steps', ms: 0.1 },
  { id: 'sitters', ms: 0.1 },
];

/**
 * Takes the parts in their order for as long as there is time for the next one. A window in two
 * halves draws everything twice, so `eyes` is 2 there.
 */
export function partsFor(kind: HallKind, budget: number, eyes = 1): readonly HallPart[] {
  if (kind === 'quiet') return [];
  let left = budget / eyes;
  const end = PARTS.findIndex(({ ms }) => (left -= ms) < -1e-9);
  return end < 0 ? PARTS : PARTS.slice(0, end);
}
