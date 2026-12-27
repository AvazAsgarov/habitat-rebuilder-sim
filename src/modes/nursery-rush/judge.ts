/** Watches who has the pieces of a whole tree at home first. */
import { canAdd } from '../../control/bot/stacks';
import { getRobot } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import { StateView } from '../../rules/state-view';
import type { RuleEvent } from '../../rules/types';
import { robotOf } from '../../sim/robot-of';
import type { WorldState } from '../../sim/types';
import { otherTeam } from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import type { DrillJudge, DrillOutcome, DrillStatus } from '../drill';
import { foulOf } from '../foul';
import type { SessionOptions } from '../types';
import { Gathering, missingFrom, STEPS } from './gathering';
import * as words from './words';

export class NurseryRushJudge implements DrillJudge {
  outcome: DrillOutcome | null = null;
  private readonly own: Gathering;
  private readonly rival: Gathering;
  private readonly robot: RobotDefinition;
  /** The pieces of a tree in the order in which this robot takes them. */
  private readonly order: readonly PieceKind[];
  private time = 0;

  constructor(private readonly options: SessionOptions) {
    const { team, robotId } = options;
    this.own = new Gathering(team);
    this.rival = new Gathering(otherTeam(team));
    this.robot = getRobot(robotId);
    this.order = this.robot.recipe.map(({ over }) => over).filter((over) => over !== 'container');
  }

  update(state: WorldState, events: readonly RuleEvent[]): void {
    if (this.outcome) return;
    const view = new StateView(state);
    this.time = state.time;
    this.own.update(view);
    this.rival.update(view);

    const robot = robotOf(state, this.options.team);
    const foul = foulOf(robot, events);
    if (foul) this.outcome = { value: null, because: foul };
    else if (this.own.isComplete) this.outcome = this.win();
    else if (this.rival.isComplete) {
      this.outcome = { value: null, because: words.lost(this.own.steps.length) };
    }
  }

  finish(): DrillOutcome {
    return (this.outcome ??= {
      value: null,
      because: words.unfinished(this.own.steps.length),
    });
  }

  get status(): DrillStatus {
    const { own, rival, outcome, time } = this;
    return {
      task: outcome?.because ?? this.task(),
      done: own.steps.length,
      of: STEPS,
      value: outcome ? outcome.value : time,
      marks: [{ kind: 'goal', area: own.home }],
      rival: { done: rival.steps.length, of: STEPS },
    };
  }

  private win(): DrillOutcome {
    const steps = [...this.own.steps];
    return { value: this.time, because: words.won(steps, this.rival.steps.length), steps };
  }

  private task(): string {
    const { inHand, has, isAcross, carriesUseful } = this.own;
    const [next] = missingFrom(this.order, has);
    const pieces = inHand.length;
    if (pieces === 0) return words.take(next!);
    if (!carriesUseful) return words.PUT_BACK;
    if (!next) return words.bring(pieces);
    if (isAcross) return words.setDown(pieces);
    return canAdd(inHand, next, this.robot.capacity) ? words.take(next) : words.bring(pieces);
  }
}
