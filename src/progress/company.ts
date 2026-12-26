import type { SavedOpponent, SavedResult } from './types';

/** What a match says about the people who played it. A MatchResult has it as well. */
export interface Company extends Pick<SavedResult, 'crew'> {
  readonly opponent?: Pick<SavedOpponent, 'robotId' | 'skill'>;
}

/** Two people played it: as a crew, or against each other. It says nothing about one of them. */
export const isForTwo = ({ crew, opponent }: Company): boolean =>
  crew === true || (opponent !== undefined && opponent.skill === undefined);
