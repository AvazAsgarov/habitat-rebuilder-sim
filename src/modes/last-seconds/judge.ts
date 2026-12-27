/**
 * Counts what the last 30 seconds have changed, as if the match ended now, and shows what is at stake.
 * A piece in the hand costs its points from the first moment: there is no later trip on which it
 * could still pay. A piece that went to the other team costs as much as before. The referee takes
 * nothing for it, but nobody should learn here that it pays.
 */
import type { PieceState, WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import { RULES, type TreeValue } from '../../spec/rules';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import type { Scores } from '../types';
import { OffScore } from './off-score';
import type { Situation } from './situation';
import { stakeOf, stakesOf } from './stakes';

const UNFAIR = "Left on the other team's side: a real referee may send you out for that.";

export class LastSecondsJudge implements DrillJudge {
  /** The clock ends this drill, and nothing else. */
  readonly outcome = null;
  private readonly offScore: OffScore;
  private readonly before: number;
  private marks: readonly Mark[];
  /** Each of them costs as much as a loose one, and the score does not show it. */
  private costly: readonly PieceState[];
  private isOver = false;

  constructor(
    private readonly situation: Situation,
    private readonly options: { readonly team: Team; readonly treeValue: TreeValue },
    start: WorldState,
    private scores: Scores,
  ) {
    this.offScore = new OffScore(options.team, start);
    this.costly = this.offScore.pieces;
    this.before = this.total;
    this.marks = this.look();
  }

  update(state: WorldState, _events: unknown, scores: Scores): void {
    this.offScore.look(state);
    this.costly = this.offScore.pieces;
    if (scores === this.scores) return;
    this.scores = scores;
    this.marks = this.look();
  }

  get status(): DrillStatus {
    const { gained, isOver } = this;
    const marks = isOver ? [] : [...this.marks, ...this.costly.map(stakeOf)];
    return { task: isOver ? '' : this.situation.title, done: 0, of: 0, value: gained, marks };
  }

  finish(state: WorldState): DrillOutcome {
    this.isOver = true;
    const value = this.gained;
    const isFair = this.offScore.broughtOver(state).length === 0;
    return isFair
      ? { value, because: this.situation.why }
      : { value, because: UNFAIR, mostStars: 2 };
  }

  settle(state: WorldState, scores: Scores): DrillOutcome {
    this.scores = scores;
    // By now the referee has counted what was in the hand.
    this.costly = this.offScore.broughtOver(state);
    return this.finish(state);
  }

  private get gained(): number {
    return this.total - this.before;
  }

  private get total(): number {
    return this.scores[this.options.team]!.total + this.costly.length * RULES['P-LOOSE'].points;
  }

  private look(): readonly Mark[] {
    const { team, treeValue } = this.options;
    return stakesOf(this.scores[team]!, treeValue);
  }
}
