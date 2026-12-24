import { IDLE } from '../../sim/types';
import type { Bot, BotOptions } from './types';

export const BOT_SKILLS = ['rookie', 'regular', 'champion'] as const;

/** A bot for one match. The same options and the same match give the same moves. */
export function createBot(_options: BotOptions): Bot {
  return { update: () => ({ command: IDLE, rescue: false }) };
}

export type * from './types';
