/** What the autopilot did, for measuring and for finding out why it failed. */
export interface TreeRecord {
  /** Match time when it stood. */
  readonly time: number;
  /** Seconds since the tree before, or since the start. */
  readonly seconds: number;
  /** Ways to the containers with a load. */
  readonly trips: number;
  /** Claw and arm keys. */
  readonly keys: number;
}

/**
 * Missed: the hand came up without the piece. Lost: it dropped a piece that it had. Fallen: what it
 * set down does not stand.
 */
export type MishapKind = 'missed' | 'lost' | 'fallen';

export interface Mishap {
  readonly time: number;
  readonly kind: MishapKind;
  /** What it was doing, in the words of the recipe. */
  readonly step: string;
}

export class Journal {
  readonly trees: TreeRecord[] = [];
  readonly mishaps: Mishap[] = [];

  note(time: number, kind: MishapKind, step: string): void {
    this.mishaps.push({ time, kind, step });
  }
}
