import { MATCH_SECONDS } from '../../spec/rules';
import { soloSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const soloMatch: ModeDefinition = {
  id: 'solo-match',
  title: 'Solo match',
  summary: 'Three minutes, the whole field to yourself, and every point and penalty counts.',
  teaches: 'Planning your trips and finishing with a clean side',
  seconds: MATCH_SECONDS,
  createSetup: soloSetup,
};
