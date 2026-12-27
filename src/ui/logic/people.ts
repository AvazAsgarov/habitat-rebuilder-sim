/** Who the two in front of the keyboard are, and what each of them has chosen. */
import { TEAM_AT, type Side } from '../../control';
import type { AssistLevel, Pace } from '../../control/types';
import { chooseFor, friendOn, paceOf } from '../../progress';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import type { Facing } from '../../spec/field';
import { JOB_NAMES } from './crew-calls';
import { robotOf } from './catalogue';
import type { Owner, Person } from './key-zones';
import { LEVEL_NAMES, PACE_NAMES } from './names';

export interface OwnChoice {
  readonly robotId: string;
  readonly level: AssistLevel;
  readonly pace: Pace;
  readonly facing: Facing;
}

/** A crew plays what one player plays, so it shares their robot and their help. */
export const choiceOf = (settings: Settings, side: Side): OwnChoice => {
  const { robotId, level, pace, facing } = settings.crew ? settings : friendOn(settings, side);
  return { robotId, level, pace: paceOf({ level, pace }), facing };
};

export const choose = (
  settings: Settings,
  side: Side,
  part: Partial<OwnChoice>,
): Partial<Settings> => (settings.crew ? part : chooseFor(settings, side, part));

/**
 * What this friend has and the other one has not: "has Full speed and Easy help". Null when a match
 * is the same for both. Two robots that differ can be seen.
 */
export function unlike(settings: Settings, side: Side): string | null {
  const own = choiceOf(settings, side);
  const other = choiceOf(settings, side === 'left' ? 'right' : 'left');
  const parts = [
    own.pace !== other.pace && `${PACE_NAMES[own.pace]} speed`,
    own.level !== other.level && `${LEVEL_NAMES[own.level]} help`,
  ].filter(Boolean);
  return parts.length > 0 ? `has ${parts.join(' and ')}` : null;
}

/** Two friends change places, and everything they have chosen goes along. */
export const swapSides = (settings: Settings): Partial<Settings> => ({
  first: friendOn(settings, 'right'),
  friend: friendOn(settings, 'left'),
});

export const swapJobs = ({ driver }: Settings): Partial<Settings> => ({
  driver: driver === 'left' ? 'right' : 'left',
});

export const OWNER_NAMES: Record<Owner, string> = { blue: 'Blue', red: 'Red', ...JOB_NAMES };

const ownerOf = ({ crew, driver }: Settings, side: Side): Owner =>
  crew ? (driver === side ? 'driver' : 'operator') : TEAM_AT[side];

/** For the drawing of the keyboard. A crew shares the robot and its help. */
export function peopleOf(
  settings: Settings,
  robots: readonly RobotDefinition[],
): Record<Side, Person & { readonly robot: RobotDefinition }> {
  const person = (side: Side) => {
    const { robotId, level } = choiceOf(settings, side);
    const robot = robotOf({ robots }, robotId);
    return { owner: ownerOf(settings, side), robot, level };
  };
  return { left: person('left'), right: person('right') };
}
