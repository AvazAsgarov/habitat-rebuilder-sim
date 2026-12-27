/** How the players share the window: a half for each of two, and after the match all for the winner. */

/** Width of the line between two halves, in CSS pixels like everything here. */
export const GAP = 4;
/** Seconds until the half of the winner fills the window. */
const GROW = 1.2;

export interface Part {
  /** The picture of this player. */
  readonly left: number;
  readonly width: number;
  /** What the other half leaves to be seen of it. */
  readonly from: number;
  readonly to: number;
}

export class Split {
  private players = 1;
  private winner: number | null = null;
  /** From 0 with two equal halves to 1 with one picture. */
  private grown = 0;

  begin(players: number): void {
    this.players = players;
    this.winner = null;
    this.grown = 0;
  }

  /** The line begins to move away from this player. */
  grow(winner: number, isAtOnce: boolean): void {
    this.winner = winner;
    if (isAtOnce) this.grown = 1;
  }

  update(dt: number): void {
    if (this.winner !== null) this.grown = Math.min(1, this.grown + dt / GROW);
  }

  /** The part of each player from left to right. Nothing is to be seen of an empty one. */
  parts(width: number): readonly Part[] {
    if (this.players === 1) return [{ left: 0, width, from: 0, to: width }];
    const [left, right] = halves(width / 2, width);
    if (this.winner === null) return [left, right];
    const away = this.winner === 0 ? width + GAP / 2 : -GAP / 2;
    const smooth = this.grown * this.grown * (3 - 2 * this.grown);
    const [first, second] = halves(width / 2 + (away - width / 2) * smooth, width);
    // The picture of the other one stays as it is while the line goes over it.
    return this.winner === 0
      ? [first, { ...right, from: second.from }]
      : [{ ...left, to: first.to }, second];
  }

  /** Whose part this place belongs to. The line itself belongs to the nearer one. */
  playerAt(x: number, width: number): number {
    const [first, second] = this.parts(width);
    return second && x > (first!.to + second.from) / 2 ? 1 : 0;
  }
}

/** Both parts beside a line with its middle here. */
function halves(line: number, width: number): readonly [Part, Part] {
  const [to, from] = [Math.round(line - GAP / 2), Math.round(line + GAP / 2)];
  return [
    { left: 0, width: to, from: 0, to },
    { left: from, width: width - from, from, to: width },
  ];
}
