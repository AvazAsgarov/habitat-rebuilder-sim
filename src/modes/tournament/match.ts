import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition } from '../types';

/** One match of a tournament. The same as any match against a bot, but its results stay apart. */
export const tournamentMatch: ModeDefinition = {
  id: 'tournament',
  title: 'Tournament',
  summary: 'Five matches, one table',
  seconds: MATCH_SECONDS,
  opponent: 'bot',
  isTournament: true,
  createSetup: duelSetup,
};
