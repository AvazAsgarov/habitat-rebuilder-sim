/**
 * Sees the steps of the learning path that a match reaches while it goes on. It looks in every match
 * of one person, whatever it was started for: a new player who begins with a whole match has carried
 * pieces over the bumper, too. Two people prove nothing, because the path is about one of them.
 */
import type { ModeDefinition, RobotStatus, SessionStatus } from '../modes/types';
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
import { BUMPER, isBeyondBumper } from '../spec/field';

export class PathWatch {
  private open: readonly Skill[] = [];
  /** What stood there from the start is nobody's work, such as the tree of a drill. */
  private before: Pick<TeamScore, 'earned' | 'trees'> | null = null;
  private isFromNursery = false;
  private hasCrossed = false;

  /** `wanted` is the step that the match is played for. It may be done again. */
  start(
    { drill, seconds }: Pick<ModeDefinition, 'drill' | 'seconds'>,
    known: Evidence,
    wanted: Skill | null,
  ): void {
    const match = { isDrill: drill !== undefined, hasClock: seconds !== null };
    const path = pathOf(known);
    this.open = SKILLS.filter(
      (skill, i) => isSeenIn(skill, match) && (skill === wanted || !path[i]!.isDone),
    );
    this.before = null;
    this.isFromNursery = this.hasCrossed = false;
  }

  /** The steps that are reached with this moment. Each comes once. */
  see({ scores, robot, rewinds }: SessionStatus): readonly Skill[] {
    const score = scores[robot.team];
    if (this.open.length === 0 || !score) return [];
    this.before ??= score;
    this.follow(robot);
    const deeds = {
      hasCrossed: this.hasCrossed,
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

  /** Only a load that was in the hand on both sides has been carried across. */
  private follow({ carrying, toolPoint: [, , z] }: RobotStatus): void {
    if (carrying === 0) this.isFromNursery = false;
    else if (z > BUMPER.centerZ) this.isFromNursery = true;
    else if (this.isFromNursery && isBeyondBumper(z)) this.hasCrossed = true;
  }
}
