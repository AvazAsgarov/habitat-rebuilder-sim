/**
 * What a perfect referee would call in a match, and for how long it can be seen. The penalties come
 * from the referee of the simulator. What a real one could see in another way is marked as open, and
 * so is everything that the official rules leave open: src/spec/readings.ts.
 */
import { LOOSE_LASTS_SECONDS } from '../../rules/limits';
import type { RuleEvent } from '../../rules/types';
import { containerAt, grow, overlaps, sideAt } from '../../rules/zones';
import type { PieceState, RobotState, WorldState } from '../../sim/types';
import { otherTeam, sideOf, TAPE_WIDTH, TEAMS, type Team } from '../../spec/field';
import { readingOf } from '../../spec/readings';
import { MAX_CARRIED, MAX_LOOSE, type PlayPenaltyId } from '../../spec/rules';
import type { Scoreboard } from '../scoreboard';
import { EARLY, type Violation } from './calls';
import { finalViolations } from './final';

/** Whoever has not seen it after so many seconds does not see it any more. */
const LONGEST = 7;
/** It is over when it has not been seen for so long: a piece may rattle in a hand. */
const GONE = 0.25;
const goneAfter = (rule: PlayPenaltyId): number =>
  rule === 'P-FIELD' ? LOOSE_LASTS_SECONDS : GONE;
/** When both robots are slower than this, in m/s, nobody can be sure that it was a hit. */
const SLOW = 0.35;
/** The speed of a hit is the highest one in so many seconds before it. */
const LOOK_BACK = 0.3;
/** Two touches with less time between them belong together. */
const PAUSE = 1;

interface Watched {
  readonly rule: PlayPenaltyId;
  readonly team: Team;
  readonly time: number;
  /** It looked like one from then on. */
  readonly since: number;
  lastSeen: number;
  /** The referee has not counted it. */
  readonly isDoubt: boolean;
  isOpen: boolean;
  isOver: boolean;
}

export class Truth {
  private readonly watched: Watched[] = [];
  private final: readonly Violation[] = [];
  private time = 0;
  private isFinished = false;
  private touchedAt = -Infinity;
  private speeds: readonly { readonly time: number; readonly speed: number }[] = [];

  /** Shows it one step of play, with the penalties that the referee gave for it. */
  watch(state: WorldState, events: readonly RuleEvent[], board: Scoreboard): void {
    const { time } = state;
    this.time = time;
    const fastest = Math.max(...state.robots.map(({ velocity: [x, , z] }) => Math.hypot(x, z)));
    this.speeds = [
      ...this.speeds.filter((one) => time - one.time < LOOK_BACK),
      { time, speed: fastest },
    ];
    for (const event of events) this.count(event);
    this.watchTouch(state);
    for (const robot of state.robots) {
      const { team } = robot;
      this.look('P-CROSS', team, isAcross(robot));
      this.look('P-FIELD', team, countLoose(state, team, board) > MAX_LOOSE);
      this.look('P-CARRY', team, board.held(state, team).length > MAX_CARRIED, false);
      this.look('P-TOUCH', team, robot.rescueIn !== null, false);
      // What began on the bumper is sure as soon as the robot is behind the tapes.
      const crossing = this.present('P-CROSS', team);
      if (crossing && !crossing.isDoubt && isBehindTapes(robot)) crossing.isOpen = false;
    }
    for (const one of this.watched) one.isOver ||= time - one.lastSeen > goneAfter(one.rule);
  }

  /** Adds what is wrong with the picture of the end. */
  finish(state: WorldState, board: Scoreboard): void {
    this.time = state.time;
    this.isFinished = true;
    this.final = finalViolations(state, board.scores);
  }

  /** Everything so far, in the order in which it happened. */
  get log(): readonly Violation[] {
    const during = this.watched.map(({ rule, team, time, since, lastSeen, isOpen }): Violation => {
      const until = Math.min(lastSeen, time + LONGEST);
      // Whoever saw it as soon as it was there was right.
      const wasLater = time - since > EARLY;
      return { rule, team, time, ...(wasLater && { since }), until, ...(isOpen && { isOpen }) };
    });
    return [...during, ...this.final];
  }

  /** Up to this moment nothing in the log will change any more. */
  get known(): number {
    if (this.isFinished) return Infinity;
    const present = this.watched.filter(
      ({ isOver, time }) => !isOver && this.time - time < LONGEST,
    );
    return Math.min(this.time, ...present.map(({ time }) => time));
  }

  /** The referee has counted it. Then it is no other one that only looks like it. */
  private count(event: RuleEvent): void {
    const { time } = this;
    const { team } = event;
    const rule = event.rule as PlayPenaltyId;
    const seen = this.present(rule, team);
    if (seen?.isDoubt) this.watched.splice(this.watched.indexOf(seen), 1);
    const isSlow = rule === 'P-HIT' && Math.max(...this.speeds.map(({ speed }) => speed)) < SLOW;
    const isOpen = isSlow || readingOf(event) !== null;
    const since = seen?.isDoubt ? seen.time : time;
    this.watched.push({
      ...{ rule, team, time, since, lastSeen: time },
      ...{ isDoubt: false, isOpen, isOver: false },
    });
  }

  /** It looks like one, and the referee has not counted it. */
  private doubt(rule: PlayPenaltyId, team: Team): void {
    const { time } = this;
    this.watched.push({
      ...{ rule, team, time, since: time, lastSeen: time },
      ...{ isDoubt: true, isOpen: true, isOver: false },
    });
  }

  /** `isDoubt`: when it looks like one and the referee has not counted it, it is an open one. */
  private look(rule: PlayPenaltyId, team: Team, isSeen: boolean, isDoubt = true): void {
    if (!isSeen) return;
    if (!this.present(rule, team) && isDoubt) this.doubt(rule, team);
    const present = this.present(rule, team);
    if (present) present.lastSeen = this.time;
  }

  /** Robots that touch without a hit: a real referee may see one there. */
  private watchTouch(state: WorldState): void {
    const { time } = this;
    if (!doRobotsTouch(state)) return;
    const isNew = time - this.touchedAt > PAUSE;
    this.touchedAt = time;
    const wasHit = this.watched.some((one) => one.rule === 'P-HIT' && time - one.time < PAUSE);
    if (isNew && !wasHit) for (const team of TEAMS) this.doubt('P-HIT', team);
  }

  private present(rule: PlayPenaltyId, team: Team): Watched | undefined {
    return this.watched.find((one) => one.rule === rule && one.team === team && !one.isOver);
  }
}

/** The drivetrain is over the line in the middle. The official text allows both tapes. */
function isAcross({ team, footprint }: RobotState): boolean {
  const { planting, lane, bumper } = sideOf(otherTeam(team));
  return [planting, lane, bumper].some((zone) => overlaps(footprint, zone));
}

/** Not only on the bumper, which has no tape. Nobody can doubt that. */
function isBehindTapes({ team, footprint }: RobotState): boolean {
  const { planting, lane } = sideOf(otherTeam(team));
  return [planting, lane].some((zone) => overlaps(footprint, grow(zone, -TAPE_WIDTH)));
}

function countLoose(state: WorldState, team: Team, board: Scoreboard): number {
  const held = new Set(TEAMS.flatMap((one) => board.held(state, one).map(({ id }) => id)));
  const isLoose = ({ id, position: [x, , z] }: PieceState): boolean =>
    sideAt(x, z) === team && containerAt(x, z) < 0 && !held.has(id);
  return state.pieces.filter(isLoose).length;
}

const doRobotsTouch = ({ contacts }: WorldState): boolean =>
  contacts.some(
    ({ a, b }) =>
      a.startsWith('robot:') && b.startsWith('robot:') && a.slice(6, 9) !== b.slice(6, 9),
  );
