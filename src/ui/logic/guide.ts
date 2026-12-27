/**
 * Guides one player through a match. Much could be said at every moment: a warning, the next move, a
 * call to the partner, news of the other robot. This chooses the one line that stands above the keys.
 */
import type { AssistLevel, Pace } from '../../control/types';
import type { Instruction } from '../../modes/drill';
import type { RobotStatus, SessionStatus } from '../../modes/types';
import type { Skill } from '../../progress';
import type { RobotDefinition } from '../../robots/types';
import { CALLS, CallWatch } from './crew-calls';
import { goalLine, goalOf } from './goal';
import { firstOf, hintsNow, NO_HINT, type Hint } from './hints';
import { keyFor, pageKey, type KeySigns } from './key-names';
import { isAcross } from './move';
import { createRivalLine } from './rival-line';
import { SlipWatch } from './slips';
import { createSteadyLine } from './steady';

/** After a step with none to follow it in this match, for this many seconds of play: what now? */
export const WHAT_NOW_SECONDS = 12;
const WHAT_NOW: Hint = { text: 'Play on, or end the match:', keys: [pageKey('pause')] };

/**
 * For this many seconds of play the whole goal stands there, before the first move. A match with a
 * countdown says it then.
 */
export const GOAL_SECONDS = 4;

export interface Lines {
  readonly shown: Hint;
  /** For a screen reader. Null when it has nothing to hear about now. */
  readonly said: Hint | null;
}

export interface Guide {
  /** The step of the learning path that the match is played for. */
  readonly step: Skill | null;
  /** `now`: milliseconds on the clock of the page. That of the match can run slower. */
  lines(
    status: SessionStatus,
    by: { readonly pace: Pace; readonly signs: KeySigns },
    now: number,
  ): Lines;
  /** The step is done. Gives the first move of the next one, or says what now. */
  reachStep(next: Skill | null, status: SessionStatus, now: number): Hint;
  /** The player went back to this second of the match. */
  goBackTo(time: number): void;
}

/** One for each match. */
export function createGuide({
  robot,
  level,
  step: first,
  isCrew,
}: {
  readonly robot: RobotDefinition;
  readonly level: AssistLevel;
  readonly step: Skill | null;
  readonly isCrew: boolean;
}): Guide {
  let step = first;
  let steady = createSteadyLine();
  let slips = new SlipWatch(robot, level);
  /** The hand has missed a piece that had fallen over. */
  let leavesFallen = false;
  /** Match time when the goal of this step came up. */
  let goalAt: number | null = null;
  /** Match time when the last step was reached. */
  let reachedAt: number | null = null;
  const rivalLine = createRivalLine();
  const calls = isCrew ? new CallWatch() : null;

  /** What to do now, in a drill or for a step of the path. */
  function moveOf(status: SessionStatus, now: number): Hint {
    if (status.drill) return drillLine(status.drill);
    if (!step) return NO_HINT;
    if (reachedAt === null) return stepLine(step, status, now);
    return status.elapsed - reachedAt < WHAT_NOW_SECONDS ? WHAT_NOW : NO_HINT;
  }

  function stepLine(skill: Skill, status: SessionStatus, now: number): Hint {
    const { phase, elapsed, robot: own } = status;
    if (phase === 'countdown') goalAt = -Infinity;
    goalAt ??= elapsed;
    leavesFallen &&= hasFallen(own);
    const seen = leavesFallen ? withoutFallen(own) : own;
    const move = goalLine(skill, { ...status, robot: seen }, robot, level);
    const isNew = elapsed - goalAt < GOAL_SECONDS;
    // The goal waits until the hand is out of the container.
    if (isNew && move.isUrgent) goalAt = elapsed;
    const goal = isNew && !move.isUrgent ? goalOf(skill, own.team) : null;
    const line = steady(goal ?? move, now);
    const slip = slips.see(own, move.takes, elapsed);
    leavesFallen ||= slip !== null && hasFallen(own) && isAcross(own);
    return slip ?? line;
  }

  return {
    get step() {
      return step;
    },
    lines(status, { pace, signs }, now) {
      const { warning, tree, pull } = hintsNow(status, robot, { level, pace }, signs);
      // Also behind a warning, so that no old line comes back after it.
      const goal = moveOf(status, now);
      const call = calls?.now(status);
      const other = rivalLine(status);
      // The driver may leave when the operator has it. Then comes how to drive.
      const move = firstOf(warning, call === CALLS['got-it'] ? NO_HINT : tree, goal);
      const isCall = !move.text && call && level === 'easy';
      const isQuiet = warning.text !== '' || reachedAt !== null;
      return {
        // Whatever the own robot needs is more important than the other one.
        shown: isCall ? { ...NO_HINT, call } : firstOf(move, pull, other),
        said: status.drill ? goal : isQuiet ? null : firstOf(move, other),
      };
    },
    reachStep(next, status, now) {
      steady = createSteadyLine();
      goalAt = status.elapsed;
      if (next) step = next;
      else reachedAt = status.elapsed;
      return moveOf(status, now);
    },
    goBackTo(time) {
      // What going back has changed shows at once.
      steady = createSteadyLine();
      slips = new SlipWatch(robot, level);
      // Whoever goes back has read the goal.
      goalAt = -Infinity;
      if (reachedAt !== null) reachedAt = Math.min(reachedAt, time);
    },
  };
}

const hasFallen = ({ building }: RobotStatus): boolean =>
  building.strays.some(({ isUpright }) => !isUpright);

/**
 * Some hands take a fallen piece only from one side. After one miss the tree is more important, and
 * what the piece costs still stands on the board.
 */
const withoutFallen = (own: RobotStatus): RobotStatus => {
  const strays = own.building.strays.filter(({ isUpright }) => isUpright);
  return { ...own, building: { ...own.building, strays } };
};

const drillLine = ({ task, keys = [] }: Instruction): Hint => ({
  text: task,
  keys: keys.map(keyFor),
});
