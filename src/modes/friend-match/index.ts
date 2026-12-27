import { MATCH_SECONDS } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const friendMatch: ModeDefinition = {
  id: 'friend-match',
  title: 'Two players',
  summary: 'Against a friend',
  teaches: 'A real opponent, who thinks of something new every time',
  seconds: MATCH_SECONDS,
  opponent: 'friend',
  createSetup: duelSetup,
};
