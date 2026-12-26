/** Who the two in front of the keyboard are, and what each of them has chosen. */
import type { Side } from '../../control';
import type { AssistLevel, Pace } from '../../control/types';
import { paceOf } from '../../progress';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { JOB_NAMES } from './calls';
import type { Owner, Person } from './key-zones';

export interface OwnChoice {
  readonly robotId: string;
  readonly level: AssistLevel;
  readonly pace: Pace;
}

/** In a match between friends the left one is blue, as on the field. */
export const choiceOf = (settings: Settings, side: Side): OwnChoice => {
  const { robotId, level, pace } = side === 'left' ? settings : settings.friend;
  return { robotId, level, pace: paceOf({ level, pace }) };
};

export function choose(settings: Settings, side: Side, part: Partial<OwnChoice>) {
  return side === 'left' ? part : { friend: { ...settings.friend, ...part } };
}

/** Two friends change places, and everything they have chosen goes along. */
export function swapSides(settings: Settings): Partial<Settings> {
  const { robotId, level, pace, camera, friend } = settings;
  return { ...friend, friend: { robotId, level, pace, camera } };
}

export const swapJobs = ({ driver }: Settings): Partial<Settings> => ({
  driver: driver === 'left' ? 'right' : 'left',
});

export const OWNER_NAMES: Record<Owner, string> = { blue: 'Blue', red: 'Red', ...JOB_NAMES };

const ownerOf = ({ crew, driver }: Settings, side: Side): Owner =>
  crew ? (driver === side ? 'driver' : 'operator') : side === 'left' ? 'blue' : 'red';

/** For the drawing of the keyboard. A crew shares the robot and its help. */
export function peopleOf(
  settings: Settings,
  robots: readonly RobotDefinition[],
): Record<Side, Person & { readonly robot: RobotDefinition }> {
  const person = (side: Side) => {
    const { robotId, level } = choiceOf(settings, settings.crew ? 'left' : side);
    const robot = robots.find(({ id }) => id === robotId) ?? robots[0]!;
    return { owner: ownerOf(settings, side), robot, level };
  };
  return { left: person('left'), right: person('right') };
}
