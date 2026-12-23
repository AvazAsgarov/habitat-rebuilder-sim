import { soloSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const freePractice: ModeDefinition = {
  id: 'free-practice',
  title: 'Free practice',
  summary: 'No clock and no opponent. Try every key and build your first tree.',
  teaches: 'The controls: driving, gripping, stacking',
  seconds: null,
  createSetup: soloSetup,
};
