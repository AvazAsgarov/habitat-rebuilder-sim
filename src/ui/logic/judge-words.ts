/** What the referee says to a student who judges a match. */
import type { Judgement } from '../../modes/judging';
import type { Mark } from '../../progress/marks';
import { shareOf } from '../../progress/marks';
import type { PenaltyId } from '../../spec/rules';
import type { Ruling } from '../types';
import { formatCount } from './format';
import { reasonFor, SIDE_NAMES } from './team-words';

export interface RulingWords {
  readonly title: string;
  readonly text: string;
}

const DOUBT = 'One referee might call this and another might not. It does not count.';
/** Where the official rules leave a question open, the simulator still has to count something. */
export const NOT_CLEAR = 'Rule not clear';
const OURS = 'We count it, but the official rules leave it open. So it does not count here.';
/** The same below the last picture, where there is less room. */
export const OURS_IN_SHORT = `${NOT_CLEAR}: we count it, but the official rules leave it open.`;

const BOTH = 'They ran into each other, so both pay.';

export function rulingWords({ kind, call, violation, doBothPay }: Ruling): RulingWords {
  const who = call ? SIDE_NAMES[call.team] : '';
  const what = violation ? reasonFor(violation.rule, violation.team, 1, violation) : '';
  const reason = doBothPay ? `${what} ${BOTH}` : what;
  switch (kind) {
    case 'right':
      return { title: 'Right!', text: reason };
    case 'missed':
      return { title: 'Missed', text: reason };
    case 'late':
      return { title: 'Too late', text: `${reason} But that was over.` };
    case 'open':
      return violation?.isOurs
        ? { title: NOT_CLEAR, text: `${reason} ${OURS}` }
        : { title: 'Hard to say', text: DOUBT };
    case 'twice':
      return { title: 'You had that one', text: 'Every mistake is called once.' };
    case 'wrong-team':
      return { title: `Not ${who}`, text: 'Look at the other robot.' };
    case 'wrong-rule':
      return { title: 'Not this rule', text: `${who} did break another one.` };
    case 'free':
      return {
        title: 'No, that was free',
        text: `${who} may touch its robot inside its own Starting Plot.`,
      };
    case 'nothing':
      return { title: 'No', text: `${who} did not do that just now.` };
  }
}

/** How many of all mistakes were seen. */
export const seenLine = ({ right, missed }: Mark): string => `${right} of ${right + missed} seen`;

export const wrongLine = ({ wrong }: Mark): string =>
  wrong === 0 ? 'no wrong calls' : formatCount(wrong, 'wrong call');

/** The rule to look out for in the next match. Null when nothing was missed. */
export function missedMost({ missed }: Pick<Judgement, 'missed'>): PenaltyId | null {
  const count = (rule: PenaltyId): number => missed.filter((one) => one.rule === rule).length;
  const rules = missed.map(({ rule }) => rule);
  return rules.reduce<PenaltyId | null>(
    (most, rule) => (most && count(most) >= count(rule) ? most : rule),
    null,
  );
}

/** Rounded down, so that 100 always means that nothing was wrong. */
export const percentOf = (mark: Mark): number => Math.floor(100 * (shareOf(mark) ?? 1));
