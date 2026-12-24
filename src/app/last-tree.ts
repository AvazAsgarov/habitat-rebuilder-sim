/** Which tree the picture shows after a match: the last one that the player finished. */
import type { Moment, MatchResult } from '../modes/types';
import type { Vec3 } from '../shared/math';
import type { Team } from '../spec/field';

export class LastTree {
  private player: Team = 'blue';
  private finished: Vec3 | null = null;

  /** A new match. */
  start(player: Team): void {
    this.player = player;
    this.finished = null;
  }

  watch(moments: readonly Moment[]): void {
    for (const { kind, team, rule, at } of moments) {
      if (kind === 'gain' && team === this.player && rule === 'S-TREE') this.finished = at;
    }
  }

  /** It may have fallen since. Then it is the nearest one that still stands, or none. */
  in({ score }: Pick<MatchResult, 'score'>): Vec3 | null {
    const { finished } = this;
    const standing = score.items.filter(({ rule }) => rule === 'S-CONE').map(({ at }) => at);
    const far = (at: Vec3): number =>
      finished ? Math.hypot(at[0] - finished[0], at[2] - finished[2]) : 0;
    return standing.reduce<Vec3 | null>(
      (best, at) => (best === null || far(at) < far(best) ? at : best),
      null,
    );
  }
}
