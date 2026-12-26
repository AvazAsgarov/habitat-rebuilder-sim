/** How many people play a match, and what that changes. */
import { isBot, type ModeDefinition, type OpponentOptions, type SessionOptions } from './types';

/** Going back would take points from an opponent, and a drill starts again with one key. */
export const allowsRewind = ({
  opponent,
  drill,
}: Pick<ModeDefinition, 'opponent' | 'drill'>): boolean => !opponent && !drill;

/**
 * Two people can share the robot. Not against a friend, for whom no keys would be left, and not in a
 * drill: its stars are about one person. In a match to judge nobody drives.
 */
export const allowsCrew = ({
  opponent,
  drill,
  isJudged,
}: Pick<ModeDefinition, 'opponent' | 'drill' | 'isJudged'>): boolean =>
  opponent !== 'friend' && !drill && !isJudged;

/** People come to watch when two robots play against each other. A match to judge is for practice. */
export const hasSpectators = ({
  opponent,
  drill,
  isJudged,
}: Pick<ModeDefinition, 'opponent' | 'drill' | 'isJudged'>): boolean =>
  opponent !== undefined && !drill && !isJudged;

/**
 * The options without what this mode does not know. Fails when the opponent is of the wrong kind.
 * A drill has a start of its own: its stars and best runs are about one and the same start.
 */
export function optionsFor(mode: ModeDefinition, options: SessionOptions): SessionOptions {
  const { opponent, crew, facing, ...others } = options;
  if (mode.opponent && !isRival(mode.opponent, opponent)) {
    throw new Error(`${mode.id} needs a ${mode.opponent} as the opponent`);
  }
  return {
    ...others,
    ...(mode.opponent && { opponent }),
    ...(crew && allowsCrew(mode) && { crew }),
    ...(facing && !mode.drill && { facing }),
  };
}

const isRival = (kind: 'bot' | 'friend', opponent: OpponentOptions | undefined): boolean =>
  opponent !== undefined && isBot(opponent) === (kind === 'bot');
