/** One match of the strategy lab: a bot keeps to a plan, and every second is written down. */
import type { BotSkill, BuildingPlan } from '../../control/bot';
import { createWorld } from '../../sim';
import type { TeamScore } from '../../rules/types';
import { MATCH_SECONDS } from '../../spec/rules';
import { Session, type WorldFactory } from '../session';
import type { BotOpponent, MatchResult, SessionOptions } from '../types';

/** Every plan gets the same hands, so that only the plan makes a difference. */
export const LAB_SKILL: BotSkill = 'champion';

/** What a student chooses. Everything else is the same for all plans. */
export interface LabChoice extends Pick<SessionOptions, 'robotId' | 'pace' | 'treeValue'> {
  /** Missing: the robot is alone on the field. */
  readonly opponent?: BotOpponent;
}

/**
 * What the display of the match shows at this second. A piece in the hand is on its way and costs nothing.
 * Only the last one is the final count: there it does.
 */
export interface Second {
  readonly total: number;
  readonly trees: number;
  /** Stacks that stand there without a cone. */
  readonly unfinished: number;
  /** Zero or negative: loose pieces, touched walls and everything else that costs points. */
  readonly penalties: number;
}

export interface PlanRun {
  readonly plan: BuildingPlan;
  readonly seed: number;
  /** One entry for each second, the start included. The last one is the result. */
  readonly seconds: readonly Second[];
  readonly result: MatchResult;
}

const secondOf = ({ total, trees, items, endPenalties, playPenalties }: TeamScore): Second => {
  const stacks = items.filter(({ rule }) => rule === 'S-BLOCK1').length;
  return { total, trees, unfinished: stacks - trees, penalties: endPenalties + playPenalties };
};

/** The mode in which the matches of this choice are played. */
export const modeOf = ({ opponent }: LabChoice): string => (opponent ? 'bot-match' : 'solo-match');

export const matchOf = (choice: LabChoice, plan: BuildingPlan, seed: number): SessionOptions => ({
  ...choice,
  modeId: modeOf(choice),
  team: 'blue',
  level: 'easy',
  seed,
  pilot: { skill: LAB_SKILL, plan },
});

/** The same choice, plan and seed always give the same match. */
export async function runPlan(
  choice: LabChoice,
  plan: BuildingPlan,
  seed: number,
  {
    makeWorld = createWorld,
    onSession,
    onSecond,
  }: {
    readonly makeWorld?: WorldFactory;
    /** Gets the match itself. When it is over, its recording can still be watched. */
    readonly onSession?: (session: Session) => void;
    /**
     * Called for every second as soon as it has been played. The match goes on when that is done, so
     * several matches can take turns.
     */
    readonly onSecond?: (second: Second, at: number) => unknown;
  } = {},
): Promise<PlanRun> {
  const session = await Session.create(matchOf(choice, plan, seed), makeWorld);
  onSession?.(session);
  const seconds: Second[] = [];
  const note = async (score: TeamScore): Promise<void> => {
    seconds.push(secondOf(score));
    await onSecond?.(seconds.at(-1)!, seconds.length - 1);
  };
  try {
    while (!session.isOver) {
      if (seconds.length < MATCH_SECONDS && session.elapsed >= seconds.length) {
        await note(session.update().status.scores.blue!);
      }
      session.step();
    }
    const { result } = session.update();
    // The last second waits until the pieces have come to rest, because only that counts.
    await note(result!.score);
    return { plan, seed, seconds, result: result! };
  } finally {
    session.dispose();
  }
}
