/** Keeps the tournament: the one that goes on, in whatever tab, or the teams that wait for a new one. */
import type { MatchResult } from '../modes/types';
import {
  add,
  begin,
  isPlayable,
  nextMatch,
  start,
  type NextMatch,
  type OwnTeam,
  type Tournament,
} from '../modes/tournament';
import { clearTournament, followTournament, loadTournament, saveTournament } from '../progress';

const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

const load = (): Tournament | null => {
  const day = loadTournament();
  return day && isPlayable(day) ? day : null;
};

export class TournamentDesk {
  private kept = load();
  /** False when the browser did not take the last change. Then only this page knows the tournament. */
  private isStored = true;
  /** Of the next tournament that begins here. */
  private seed = newSeed();

  /** Calls back when another tab has changed something. */
  constructor(changed: () => void) {
    followTournament(() => {
      this.refresh();
      changed();
    });
  }

  /** With nothing played yet when no tournament goes on. `own` counts only then. */
  today(own: OwnTeam): Tournament {
    return this.kept ?? begin(this.seed, own);
  }

  /** The next match begins now. Null when all of them were played. */
  start(own: OwnTeam): NextMatch | null {
    this.refresh();
    const day = this.today(own);
    const next = nextMatch(day);
    if (next) this.keep(start(day));
    return next;
  }

  /** False when the result does not count: another tab was faster, or it has deleted the tournament. */
  add(result: MatchResult): boolean {
    this.refresh();
    const day = this.kept;
    const after = day && add(day, result);
    if (!after || after === day) return false;
    this.keep(after);
    return true;
  }

  /** The last match was played. */
  get isOver(): boolean {
    return this.kept !== null && nextMatch(this.kept) === null;
  }

  /** Other teams, and an empty table. */
  renew(): void {
    clearTournament();
    this.kept = null;
    this.isStored = true;
    this.seed = newSeed();
  }

  /** The storage event of another tab may still be on its way. */
  private refresh(): void {
    if (this.isStored) this.kept = load();
  }

  private keep(day: Tournament): void {
    this.kept = day;
    this.isStored = saveTournament(day);
  }
}
