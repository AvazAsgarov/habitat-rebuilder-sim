/**
 * Sees the steps of the learning path that a match reaches while it goes on. It looks in every match
 * of one person, whatever it was started for: a new player who begins with a whole match has carried
 * pieces over the bumper, too. Two people prove nothing, because the path is about one of them.
 */
import type { ModeDefinition, SessionStatus } from '../modes/types';
import { Crossings } from '../modes/work';
import {
  isReached,
  isSeenIn,
  nextStep,
  pathOf,
  SKILLS,
  type Evidence,
  type Skill,
} from '../progress';
import type { TeamScore } from '../rules/types';

/**
 * Seconds of play before the score is taken as the one of the start. In the countdown it is always 0:
 * the referee counts for the first time when the pieces rest on the floor. Nobody builds that fast.
 */
const FIRST_COUNT = 0.1;

export class PathWatch {
  private open: readonly Skill[];
  /** What stood there from the start is nobody's work, such as the tree of a drill. */
  private before: Pick<TeamScore, 'earned' | 'trees'> | null = null;
  private readonly crossings = new Crossings();

  /** `wanted` is the step that the match is played for. It may be done again. */
  constructor(
    { drill, seconds }: Pick<ModeDefinition, 'drill' | 'seconds'>,
    known: Evidence,
    wanted: Skill | null,
  ) {
    const match = { isDrill: drill !== undefined, hasClock: seconds !== null };
    const path = pathOf(known);
    this.open = SKILLS.filter(
      (skill, i) => isSeenIn(skill, match) && (skill === wanted || !path[i]!.isDone),
    );
  }

  /** The steps that are reached with this moment. Each comes once. */
  see({ scores, robot, rewinds, elapsed }: SessionStatus): readonly Skill[] {
    const score = scores[robot.team];
    if (this.open.length === 0 || !score || elapsed < FIRST_COUNT) return [];
    this.before ??= score;
    this.crossings.see(robot.carrying, robot.toolPoint[2]);
    const deeds = {
      hasCrossed: this.crossings.trips > 0,
      earned: score.earned - this.before.earned,
      trees: score.trees - this.before.trees,
    };
    const reached = this.open.filter((skill) => isReached(skill, deeds, rewinds));
    if (reached.length > 0) this.open = this.open.filter((skill) => !reached.includes(skill));
    return reached;
  }

  /** The next step of the path, if this match can reach it as well. */
  next(known: Evidence): Skill | null {
    const skill = nextStep(pathOf(known))?.skill;
    return this.open.find((one) => one === skill) ?? null;
  }
}
