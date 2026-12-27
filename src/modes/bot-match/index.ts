import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const botMatch: ModeDefinition = {
  id: 'bot-match',
  title: 'Full match',
  group: 'play',
  summary: 'Against a bot',
  seconds: MATCH_SECONDS,
  opponent: 'bot',
  createSetup: duelSetup,
};
