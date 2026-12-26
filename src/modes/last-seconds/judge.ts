/**
 * Counts what the last 30 seconds have changed, as if the match ended now, and shows what is at stake.
 * A piece in the hand costs its points from the first moment: there is no later trip on which it
 * could still pay.
 */
import type { WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import { RULES, type TreeValue } from '../../spec/rules';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import type { Scores } from '../types';
import { InHand } from './in-hand';
import type { Situation } from './situation';
import { stakeOfHeld, stakesOf } from './stakes';

export class LastSecondsJudge implements DrillJudge {
  /** The clock ends this drill, and nothing else. */
  readonly outcome = null;
  private readonly inHand: InHand;
  private readonly before: number;
  private marks: readonly Mark[];
  private isOver = false;
  /** After the end the referee has counted what was in the hand. */
  private isSettled = false;

  constructor(
    private readonly situation: Situation,
    private readonly options: { readonly team: Team; readonly treeValue: TreeValue },
    start: WorldState,
    private scores: Scores,
  ) {
    this.inHand = new InHand(options.team, start);
    this.before = this.total;
    this.marks = this.look();
  }

  update(state: WorldState, _events: unknown, scores: Scores): void {
    this.inHand.look(state);
    if (scores === this.scores) return;
    this.scores = scores;
    this.marks = this.look();
  }

  get status(): DrillStatus {
    const { gained, isOver } = this;
    const marks = isOver ? [] : [...this.marks, ...this.inHand.pieces.map(stakeOfHeld)];
    return { task: isOver ? '' : this.situation.title, done: 0, of: 0, value: gained, marks };
  }

  finish(): DrillOutcome {
    this.isOver = true;
    return { value: this.gained, because: this.situation.why };
  }

  settle(scores: Scores): DrillOutcome {
    this.scores = scores;
    this.isSettled = true;
    return this.finish();
  }

  private get gained(): number {
    return this.total - this.before;
  }

  private get total(): number {
    const held = this.isSettled ? 0 : this.inHand.pieces.length;
    return this.scores[this.options.team]!.total + held * RULES['P-HELD'].points;
  }

  private look(): readonly Mark[] {
    const { team, treeValue } = this.options;
    return stakesOf(this.scores[team]!, treeValue);
  }
}
