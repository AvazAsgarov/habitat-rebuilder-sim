import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const botMatch: ModeDefinition = {
  id: 'bot-match',
  title: 'Full match',
  summary: 'Three minutes against a bot. You share one nursery.',
  teaches: 'Choosing your next piece, and keeping clear of the other robot',
  seconds: MATCH_SECONDS,
  opponent: 'bot',
  createSetup: duelSetup,
};
