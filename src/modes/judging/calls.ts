/** Compares the calls of a student with what the real referee saw. */
import type { Mark } from '../../progress/marks';
import type { Team } from '../../spec/field';
import type { Offence } from '../../spec/readings';
import type { CrossedAt, PenaltyId } from '../../spec/rules';

/** What a student has called. */
export interface Call {
  readonly rule: PenaltyId;
  readonly team: Team;
  /** Match time in seconds. For the final state: the end of the match. */
  readonly time: number;
}

/** Something that the referee counted, or that another one might count. */
export interface Violation extends Offence, CrossedAt {
  readonly rule: PenaltyId;
  readonly team: Team;
  /** Match time in seconds. */
  readonly time: number;
  /** It could be seen from then on, and the referee counted it only later. */
  readonly since?: number;
  /** Until then it can still be seen, such as a fourth piece in the hand. */
  readonly until: number;
  /** Nobody can be sure: the rules leave it open, or it can hardly be seen. It never counts. */
  readonly isOpen?: true;
  /** It is open only because of the rules: the referee of the simulator has counted it. */
  readonly isOurs?: true;
}

/** The referee of the simulator has decided it, so there is a scene of it. */
export const isDecided = ({ isOpen, isOurs }: Violation): boolean => !isOpen || isOurs === true;

export type Verdict =
  | { readonly kind: 'right' | 'open'; readonly violation: Violation }
  /** It had been called already. */
  | { readonly kind: 'twice'; readonly violation: Violation }
  /** It was true, but it is over. It counts as missed, and not as a wrong call on top of that. */
  | { readonly kind: 'late'; readonly violation: Violation }
  /** Somebody did break a rule just then: the other team, or another rule. */
  | { readonly kind: 'wrong-team' | 'wrong-rule'; readonly violation: Violation }
  /** That did happen, and the rules allow it there. */
  | { readonly kind: 'free' }
  | { readonly kind: 'nothing' };

export interface Judgement {
  /** One for each call, in the same order. */
  readonly verdicts: readonly Verdict[];
  readonly missed: readonly Violation[];
  /**
   * Both robots drove into each other, and the student called one of them. Who saw the hit has not
   * missed it, so the other half counts only when it is called, too.
   */
  readonly spared: readonly Violation[];
}

/** Seconds that a referee has for a call after it can no longer be seen. */
export const REACTION = 3;
/** A referee who sees it coming may be so many seconds early. */
export const EARLY = 0.5;
/** A late call belongs to something that is not longer ago than this. */
const REMEMBERS = 15;

const isAbout = (call: Pick<Call, 'time'>, { time, since = time }: Violation): boolean =>
  call.time >= since - EARLY;
const isInTime = (call: Pick<Call, 'time'>, one: Violation): boolean =>
  isAbout(call, one) && call.time <= one.until + REACTION;

/** One hit for which both teams pay. */
const isSameHit = (one: Violation, other: Violation): boolean =>
  one.rule === 'P-HIT' && other.rule === 'P-HIT' && one.time === other.time;

/** Both robots drove into each other, and the referee is sure about both. */
export const doBothPay = (one: Violation, log: readonly Violation[]): boolean =>
  !one.isOpen &&
  log.some((other) => isSameHit(one, other) && other.team !== one.team && !other.isOpen);

const newestFirst = (one: Violation, other: Violation): number => other.time - one.time;

/**
 * Judges all calls up to now. `now` is the match time: what can still be called is not missed yet.
 * Without it the match is over. `free`: what looks like a mistake and is none.
 */
export function judgeCalls(
  calls: readonly Call[],
  log: readonly Violation[],
  now = Infinity,
  free: readonly Violation[] = [],
): Judgement {
  const called = new Set<Violation>();
  const verdicts = calls.map((call): Verdict => {
    const about = log.filter((one) => isAbout(call, one)).sort(newestFirst);
    const inTime = about.filter((one) => isInTime(call, one));
    const same = ({ rule, team }: Violation): boolean => rule === call.rule && team === call.team;
    const sure = inTime.filter((one) => same(one) && !one.isOpen);
    // Of two hits in a row the older one goes first: otherwise it would be lost.
    const right = sure.filter((one) => !called.has(one)).at(-1);
    if (right) {
      called.add(right);
      return { kind: 'right', violation: right };
    }
    const open = inTime.find((one) => same(one) && one.isOpen);
    if (open) return { kind: 'open', violation: open };
    if (sure[0]) return { kind: 'twice', violation: sure[0] };
    if (free.some((one) => same(one) && isInTime(call, one))) return { kind: 'free' };
    const others = inTime.filter((one) => !one.isOpen && !called.has(one));
    const otherTeam = others.find(({ rule }) => rule === call.rule);
    if (otherTeam) return { kind: 'wrong-team', violation: otherTeam };
    const late = about.find(
      (one) => same(one) && !one.isOpen && !called.has(one) && call.time - one.until < REMEMBERS,
    );
    if (late) return { kind: 'late', violation: late };
    const otherRule = others.find(({ team }) => team === call.team);
    if (otherRule) return { kind: 'wrong-rule', violation: otherRule };
    return { kind: 'nothing' };
  });
  const past = log.filter((one) => !one.isOpen && !called.has(one) && one.until + REACTION < now);
  const isSpared = (one: Violation): boolean => [...called].some((other) => isSameHit(one, other));
  return {
    verdicts,
    missed: past.filter((one) => !isSpared(one)),
    spared: past.filter(isSpared),
  };
}

const WRONG: readonly Verdict['kind'][] = ['twice', 'wrong-team', 'wrong-rule', 'free', 'nothing'];
export const isWrong = ({ kind }: Verdict): boolean => WRONG.includes(kind);

export const markOf = ({ verdicts, missed }: Judgement): Mark => ({
  right: verdicts.filter(({ kind }) => kind === 'right').length,
  wrong: verdicts.filter(isWrong).length,
  missed: missed.length,
});
