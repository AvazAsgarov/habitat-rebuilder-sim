import { MATCH_SECONDS } from '../../spec/rules';
import { soloSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const soloMatch: ModeDefinition = {
  id: 'solo-match',
  title: 'Solo match',
  summary: `${MATCH_SECONDS / 60} minutes`,
  teaches: 'Planning your trips and finishing with a clean side',
  seconds: MATCH_SECONDS,
  hall: 'event',
  createSetup: soloSetup,
};
