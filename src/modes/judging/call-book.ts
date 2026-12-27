/** What a student has called in one match, and what came of it. */
import type { Team } from '../../spec/field';
import type { EndPenaltyId } from '../../spec/rules';
import { judgeCalls, type Call, type Judgement, type Verdict, type Violation } from './calls';
import { END_RULES } from './final';

/** How one side looks at the end: one rule, and what the student said about it. */
export interface EndAnswer {
  readonly rule: EndPenaltyId;
  readonly isMarked: boolean;
  /** `fine`: nothing is broken, and the student said so. */
  readonly kind: 'right' | 'wrong' | 'missed' | 'open' | 'fine';
  /** What is broken there. */
  readonly violation: Violation | null;
}

/** Every message from the computer brings a new copy of the whole log. */
const isCopy = (one: Violation, other: Violation): boolean =>
  one.rule === other.rule &&
  one.team === other.team &&
  one.time === other.time &&
  one.until === other.until &&
  one.isOpen === other.isOpen;

const isOfEnd = ({ rule }: Violation): boolean => (END_RULES as readonly string[]).includes(rule);

export class CallBook {
  private calls: readonly Call[] = [];
  private log: readonly Violation[] = [];
  private free: readonly Violation[] = [];
  private now = 0;
  private readonly judgedSides = new Set<Team>();
  private judged: Judgement = { verdicts: [], missed: [], spared: [] };

  /** The same object as long as nothing new was judged, so that a page is written rarely. */
  get judgement(): Judgement {
    return this.judged;
  }

  get all(): readonly Call[] {
    return this.calls;
  }

  /** Everything that counts so far, right or missed. */
  get violations(): readonly Violation[] {
    const { spared } = this.judged;
    return this.known.filter((one) => !one.isOpen && one.time <= this.now && !spared.includes(one));
  }

  /** The match has been played on: its log is longer now. What was judged stays the same object. */
  learn(log: readonly Violation[], free: readonly Violation[] = []): void {
    this.free = free;
    this.log = log.map((one) => this.log.find((known) => isCopy(known, one)) ?? one);
  }

  /** The student has seen the match up to here. What cannot be called any more is missed. */
  watchTo(time: number): void {
    this.now = time;
    this.judge();
  }

  call(call: Call): Verdict {
    this.calls = [...this.calls, call];
    this.judge();
    return this.judged.verdicts.at(-1)!;
  }

  /** From the still picture of the end. Without a mark the student says that all is well. */
  judgeSide(team: Team, marked: ReadonlySet<EndPenaltyId>, time: number): EndAnswer[] {
    this.judgedSides.add(team);
    this.now = Infinity;
    const rules = END_RULES.filter((rule) => marked.has(rule));
    this.calls = [...this.calls, ...rules.map((rule): Call => ({ rule, team, time }))];
    this.judge();
    return END_RULES.map((rule) => {
      const violation = this.known.find((one) => one.rule === rule && one.team === team) ?? null;
      const isMarked = marked.has(rule);
      const kind = violation?.isOpen
        ? 'open'
        : violation
          ? isMarked
            ? 'right'
            : 'missed'
          : isMarked
            ? 'wrong'
            : 'fine';
      return { rule, isMarked, kind, violation };
    });
  }

  /** The picture of the end belongs to it only when the student has judged that side. */
  private get known(): readonly Violation[] {
    return this.log.filter((one) => !isOfEnd(one) || this.judgedSides.has(one.team));
  }

  private judge(): void {
    const next = judgeCalls(this.calls, this.known, this.now, this.free);
    const { verdicts, missed, spared } = this.judged;
    const isSame =
      next.verdicts.length === verdicts.length &&
      next.missed.length === missed.length &&
      next.spared.length === spared.length;
    if (!isSame) this.judged = next;
  }
}
