import { soloSetup } from '../setup';
import type { ModeDefinition } from '../types';

export const freePractice: ModeDefinition = {
  id: 'free-practice',
  title: 'Free practice',
  group: 'play',
  summary: 'No clock',
  seconds: null,
  createSetup: soloSetup,
};
