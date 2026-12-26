/** Counts what the last 30 seconds have changed, and shows what is at stake. */
import type { Team } from '../../spec/field';
import type { TreeValue } from '../../spec/rules';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import type { Scores } from '../types';
import type { Situation } from './situation';
import { stakesOf } from './stakes';

export class LastSecondsJudge implements DrillJudge {
  /** The clock ends this drill, and nothing else. */
  readonly outcome = null;
  private readonly before: number;
  private scores: Scores;
  private marks: readonly Mark[];
  private isOver = false;

  constructor(
    private readonly situation: Situation,
    private readonly options: { readonly team: Team; readonly treeValue: TreeValue },
    start: Scores,
  ) {
    this.before = start[options.team]!.total;
    this.scores = start;
    this.marks = this.look();
  }

  update(_state: unknown, _events: unknown, scores: Scores): void {
    if (scores === this.scores) return;
    this.scores = scores;
    this.marks = this.look();
  }

  get status(): DrillStatus {
    const { gained, marks, isOver } = this;
    const { title } = this.situation;
    return { task: isOver ? '' : title, done: 0, of: 0, value: gained, marks: isOver ? [] : marks };
  }

  finish(): DrillOutcome {
    this.isOver = true;
    return { value: this.gained, because: this.situation.why };
  }

  settle(scores: Scores): DrillOutcome {
    this.scores = scores;
    return this.finish();
  }

  private get gained(): number {
    return this.scores[this.options.team]!.total - this.before;
  }

  private look(): readonly Mark[] {
    const { team, treeValue } = this.options;
    return stakesOf(this.scores[team]!, treeValue);
  }
}
