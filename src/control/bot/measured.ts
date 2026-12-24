/**
 * What the bot reaches on each level with each robot. `npm run measure:bot` plays the matches and
 * writes the numbers; nobody types them in.
 */
import type { MatchAverage } from '../../robots/measured';
import data from './measured.json' with { type: 'json' };
import type { BotSkill } from './types';

/** For each level the average of several matches alone on the field, with trees worth 140 points. */
export interface BotMeasurement extends Readonly<Record<BotSkill, MatchAverage>> {
  readonly robotId: string;
}

export const BOT_MEASURED: readonly BotMeasurement[] = data;

export const botMeasuredOf = (robotId: string): BotMeasurement | undefined =>
  BOT_MEASURED.find((entry) => entry.robotId === robotId);
