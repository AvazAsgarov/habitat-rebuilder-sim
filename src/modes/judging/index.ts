import type { AssistLevel } from '../../control/types';
import { MATCH_SECONDS, type PlayPenaltyId } from '../../spec/rules';
import { duelSetup } from '../setup';
import type { ModeDefinition, SessionOptions } from '../types';
import { MATCHES, SEEDS } from './matches';

export { FINGERPRINTS, MATCHES } from './matches';
export {
  doBothPay,
  isDecided,
  isWrong,
  markOf,
  type Call,
  type Judgement,
  type Verdict,
  type Violation,
} from './calls';
export { CallBook, type EndAnswer } from './call-book';
export { END_RULES } from './final';
export { clipOf } from './clip-of';

/** What can be called during the match, in the order in which it stands on the screen. */
export const PLAY_RULES = [
  'P-CROSS',
  'P-HIT',
  'P-CARRY',
  'P-FIELD',
  'P-TOUCH',
] as const satisfies readonly PlayPenaltyId[];

export const judging: ModeDefinition = {
  id: 'judging',
  title: 'Be the referee',
  summary: 'Two bots break the rules',
  group: 'think',
  seconds: MATCH_SECONDS,
  opponent: 'bot',
  isJudged: true,
  createSetup: duelSetup,
};

/** What nobody chooses in a match without a driver. */
const NO_DRIVER = { level: 'easy' as AssistLevel, treeValue: 140 } as const;

/** Everything about one of the matches, counted from 1. */
export function judgedOptions(number: number): SessionOptions {
  const { skill, blue, red } = MATCHES[number - 1]!;
  return {
    ...NO_DRIVER,
    modeId: judging.id,
    team: 'blue',
    robotId: blue.robotId,
    opponent: { robotId: red.robotId, skill },
    seed: SEEDS[number - 1]!,
    careless: { blue: blue.careless, red: red.careless },
  };
}
