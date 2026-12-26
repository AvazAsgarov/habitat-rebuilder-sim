/** Which tree the picture shows after a match: the last one that the team finished. */
import type { Moment, MatchResult } from '../modes/types';
import type { Vec3 } from '../shared/math';

export class LastTree {
  private finished: readonly Moment[] = [];

  /** A new match. */
  start(): void {
    this.finished = [];
  }

  /** The player went back: later trees were never built. */
  forgetAfter(time: number): void {
    this.finished = this.finished.filter((tree) => tree.time <= time);
  }

  watch(moments: readonly Moment[]): void {
    const trees = moments.filter(({ kind, rule }) => kind === 'gain' && rule === 'S-TREE');
    this.finished = [...this.finished, ...trees];
  }

  /** It may have fallen since. Then it is the nearest one that still stands, or none. */
  of({ team, score }: Pick<MatchResult, 'team' | 'score'>): Vec3 | null {
    const finished = this.finished.filter((tree) => tree.team === team).at(-1)?.at;
    const standing = score.items.filter(({ rule }) => rule === 'S-CONE').map(({ at }) => at);
    const far = (at: Vec3): number =>
      finished ? Math.hypot(at[0] - finished[0], at[2] - finished[2]) : 0;
    return standing.reduce<Vec3 | null>(
      (best, at) => (best === null || far(at) < far(best) ? at : best),
      null,
    );
  }
}
