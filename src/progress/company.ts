/** What two people are for each other, in what they played and in what they have chosen. */
import type { KeySetId, Side } from '../control/key-sets';
import type { FriendSettings, KeysChecked, SavedOpponent, SavedResult, Settings } from './types';

/** What a match says about the people who played it. A MatchResult has it as well. */
export interface Company extends Pick<SavedResult, 'crew'> {
  readonly opponent?: Pick<SavedOpponent, 'robotId' | 'skill'>;
}

/** Two people played it: as a crew, or against each other. It says nothing about one of them. */
export const isForTwo = ({ crew, opponent }: Company): boolean =>
  crew === true || (opponent !== undefined && opponent.skill === undefined);

/** What the friend on this side plays with. */
export function friendOn(settings: Settings, side: Side): FriendSettings {
  if (side === 'right' && settings.friend) return settings.friend;
  const { robotId, level, pace, camera, facing } = settings.first ?? settings;
  return { robotId, level, pace, camera, facing };
}

/**
 * One of two friends chooses something else. The other one keeps what both had until now, and what
 * the first player plays with alone stays as it is.
 */
export function chooseFor(
  settings: Settings,
  side: Side,
  part: Partial<FriendSettings>,
): Pick<Settings, 'first' | 'friend'> {
  const [first, friend] = [friendOn(settings, 'left'), friendOn(settings, 'right')];
  return side === 'right'
    ? { first, friend: { ...friend, ...part } }
    : { first: { ...first, ...part }, friend };
}

export const checkFor = (crew: boolean, keySet: KeySetId): KeysChecked =>
  `${crew ? 'crew' : 'friends'}-${keySet}`;
