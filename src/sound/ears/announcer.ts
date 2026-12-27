/** Decides which signals a match gives, and when. It knows no sounds, only their names. */
import type { Moment, SessionStatus } from '../../modes/types';
import type { Team } from '../../spec/field';
import type { Signal } from '../make/signals';

/** Whose signal it is: of a person here, of the other team, or of both. */
export type Whose = Team | null;

export interface Call {
  readonly signal: Signal;
  readonly whose: Whose;
  /** Something of the opponent: good to know, but no more than that. */
  readonly isFar: boolean;
}

/** From here on every second is heard, and the last three as loud as before the start. */
const LAST = 10;
const COUNTED = 3;

/** What a piece says when it counts. The higher it stands, the higher the note. */
const GAINS: Partial<Record<string, Signal>> = {
  'S-BLOCK1': 'block-1',
  'S-BLOCK2': 'block-2',
  'S-CONE': 'cone',
  'S-TREE': 'tree',
};

const forAll = (signal: Signal): Call => ({ signal, whose: null, isFar: false });

export class Announcer {
  private before: Pick<SessionStatus, 'phase' | 'countdown' | 'remaining' | 'rewinds'> | null =
    null;

  constructor(private readonly players: readonly Team[]) {}

  /** Nobody listened for a while. What the clock did meanwhile is no news any more. */
  forget(): void {
    this.before = null;
  }

  /** The clock: what the time since the last picture was worth a signal. */
  follow(status: SessionStatus): Call[] {
    const { before } = this;
    const { phase, countdown, remaining, rewinds } = status;
    this.before = { phase, countdown, remaining, rewinds };
    // Whoever went back hears no start: the match has long begun.
    const isFirstStart = rewinds === 0;
    if (phase === 'countdown') {
      const isNew = before?.phase !== 'countdown' || before.rewinds !== rewinds;
      const second = Math.ceil(countdown);
      if (!isNew && second === Math.ceil(before.countdown)) return [];
      return second > 0 ? [forAll(isFirstStart ? 'count' : 'tick')] : [];
    }
    if (!before) return [];
    if (phase === 'running') {
      if (before.phase === 'countdown') return isFirstStart ? [forAll('start')] : [];
      if (remaining === null || before.remaining === null) return [];
      const second = Math.ceil(remaining);
      if (second > LAST || second < 1 || second >= Math.ceil(before.remaining)) return [];
      return [forAll(second <= COUNTED ? 'count' : 'tick')];
    }
    // Nothing ends that never began.
    return before.phase === 'running' ? [forAll('end')] : [];
  }

  tell(moments: readonly Moment[]): Call[] {
    return moments.flatMap((moment) => this.callFor(moment) ?? []);
  }

  private callFor({ kind, team, rule }: Moment): Call | null {
    const isOwn = this.players.includes(team);
    const call = (signal: Signal, isFar = !isOwn): Call => ({ signal, whose: team, isFar });
    switch (kind) {
      case 'penalty':
        return call('whistle');
      case 'last-seconds':
        return forAll('last-seconds');
      case 'lead':
        // Two friends hear the same: one of them is ahead.
        return call(isOwn ? 'ahead' : 'behind', false);
      case 'gain':
        // Of the opponent only what changes a match: a whole tree.
        if (!isOwn && rule !== 'S-TREE') return null;
        // A penalty that is gone again is worth a note, too.
        return call(GAINS[rule ?? ''] ?? 'block-1');
      case 'loss':
        return isOwn ? call('loss') : null;
    }
  }
}

/** Signals that come at the same time are heard one after the other, the most important one first. */
const RANK: readonly Signal[] = ['whistle', 'tree', 'loss', 'cone', 'block-2', 'block-1'];
const rankOf = ({ signal }: Call): number => {
  const rank = RANK.indexOf(signal);
  return rank < 0 ? RANK.length : rank;
};
/** Seconds from one signal to the next, and the longest time that one may wait. */
const APART = 0.34;
const LATE = 1.1;
/** Seconds without a second whistle: one is enough for everything that went wrong at once. */
const WHISTLE_REST = 1.5;
/** The clock is never late and never waits for anything. */
const ON_TIME: readonly Signal[] = ['count', 'tick', 'start', 'end'];

export class Queue {
  private free = -Infinity;
  private whistled = -Infinity;

  /** When each signal has to sound, on the same clock as `now`, in seconds. */
  plan(calls: readonly Call[], now: number): (Call & { readonly at: number })[] {
    return [...calls]
      .sort((one, other) => rankOf(one) - rankOf(other))
      .flatMap((call) => {
        if (ON_TIME.includes(call.signal)) return [{ ...call, at: now }];
        if (call.signal === 'whistle' && now - this.whistled < WHISTLE_REST) return [];
        const at = Math.max(now, this.free);
        if (at - now > LATE) return [];
        this.free = at + APART;
        if (call.signal === 'whistle') this.whistled = at;
        return [{ ...call, at }];
      });
  }

  clear(): void {
    this.free = -Infinity;
    this.whistled = -Infinity;
  }
}
