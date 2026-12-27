import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const friendMatch: ModeDefinition = {
  id: 'friend-match',
  title: 'Two players',
  summary: 'Against a friend',
  seconds: MATCH_SECONDS,
  opponent: 'friend',
  createSetup: duelSetup,
};
