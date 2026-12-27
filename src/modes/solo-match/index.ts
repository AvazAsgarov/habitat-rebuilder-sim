import { MATCH_SECONDS } from '../../spec/rules';
import { soloSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const soloMatch: ModeDefinition = {
  id: 'solo-match',
  title: 'Solo match',
  group: 'play',
  summary: `${MATCH_SECONDS / 60} minutes`,
  seconds: MATCH_SECONDS,
  createSetup: soloSetup,
};
