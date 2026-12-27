/** Why a bot stands still, for the match display. Without a word a player thinks that it crashed. */
import { length, sub } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import type { Player } from '../autopilot/player';
import type { Escape } from './escape';
import type { Standstill } from './types';

/** For so many seconds nobody wonders. A Rookie thinks for 1.6 seconds before every key. */
const WONDERS = 5;
/** A robot or a hand that has moved less than this, in metres, has not moved. */
const MOVES = 0.02;

export class StandstillWatch {
  private from: RobotState | null = null;
  private since = 0;

  constructor(
    private readonly player: Player,
    private readonly escape: Pick<Escape, 'failingFor' | 'isHelpComing'>,
    private readonly hasFinished: () => boolean,
  ) {}

  /** Call once in every step. */
  see(): Standstill | null {
    const { own, time } = this.player;
    if (!this.from || own.rescueIn !== null || hasMoved(this.from, own)) {
      this.from = own;
      this.since = time;
    }
    if (time - this.since < WONDERS) return null;
    if (this.hasFinished()) return 'finished';
    if (this.escape.failingFor < WONDERS) return null;
    return this.escape.isHelpComing ? 'waits for rescue' : 'stuck';
  }
}

const hasMoved = (before: RobotState, now: RobotState): boolean =>
  length(sub(now.position, before.position)) > MOVES ||
  length(sub(now.toolPoint, before.toolPoint)) > MOVES;
