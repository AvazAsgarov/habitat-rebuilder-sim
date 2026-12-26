import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const botMatch: ModeDefinition = {
  id: 'bot-match',
  title: 'Full match',
  summary: 'Against a bot',
  teaches: 'Choosing your next piece, and keeping clear of the other robot',
  seconds: MATCH_SECONDS,
  hall: 'event',
  opponent: 'bot',
  createSetup: duelSetup,
};
