/**
 * What a perfect referee would call in a match, and for how long it can be seen. The penalties come
 * from the referee of the simulator. What a real one could see in another way is marked as open, and
 * so is everything that the official rules leave open: src/spec/readings.ts.
 */
import { LOOSE_LASTS_SECONDS } from '../../rules/limits';
import type { RuleEvent } from '../../rules/types';
import { CLOSED, containerAt, grow, overlaps, sideAt } from '../../rules/zones';
import type { PieceState, RobotState, WorldState } from '../../sim/types';
import { otherTeam, sideOf, TEAMS, type Team } from '../../spec/field';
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
/** What is gone sooner than this, in seconds, nobody could have called. */
const BRIEF = 1;
/** When both robots are slower than this, in m/s, nobody can be sure that it was a hit. */
const SLOW = 0.35;
/** With less of a robot behind the tapes, in metres, nobody sees from the edge of the field that it is there. */
const SEEN = 0.02;
/** The speed of a hit is the highest one in so many seconds before it. */
const LOOK_BACK = 0.3;
/** Two touches with less time between them belong together. */
const PAUSE = 1;

interface Watched {
  readonly rule: PlayPenaltyId;
  readonly team: Team;
  /** What the rules leave open about it, and what gives it words of its own. */
  about: Pick<RuleEvent, 'onBumper' | 'inLane' | 'byPush'>;
  readonly time: number;
  /** It looked like one from then on. */
  readonly since: number;
  /** Everybody could see it from then on. The referee counts a load a moment later. */
  readonly shownSince: number;
  lastSeen: number;
  /** The referee has not counted it. */
  readonly isDoubt: boolean;
  isOpen: boolean;
  isOver: boolean;
}

export class Truth {
  private readonly watched: Watched[] = [];
  /** Rescues inside the own Starting Plot, the only place where the team may touch its robot. */
  private readonly freeRescues: { readonly team: Team; readonly time: number; until: number }[] =
    [];
  private final: readonly Violation[] = [];
  private time = 0;
  private isFinished = false;
  private touchedAt = -Infinity;
  private speeds: readonly { readonly time: number; readonly speed: number }[] = [];
  /** When each team took too many pieces into the hand, and when it still had them. */
  private readonly loads: Partial<Record<Team, { readonly since: number; lastSeen: number }>> = {};

  /** Shows it one step of play, with the penalties that the referee gave for it. */
  watch(state: WorldState, events: readonly RuleEvent[], board: Scoreboard): void {
    const { time } = state;
    this.time = time;
    const fastest = Math.max(...state.robots.map(({ velocity: [x, , z] }) => Math.hypot(x, z)));
    this.speeds = [
      ...this.speeds.filter((one) => time - one.time < LOOK_BACK),
      { time, speed: fastest },
    ];
    for (const { team } of state.robots) this.watchLoad(state, team, board);
    for (const event of events) this.count(event);
    this.watchTouch(state);
    for (const robot of state.robots) {
      const { team } = robot;
      this.look('P-CROSS', team, isAcross(robot));
      this.look('P-FIELD', team, countLoose(state, team, board) > MAX_LOOSE);
      this.look('P-CARRY', team, this.loads[team]?.lastSeen === time, false);
      this.look('P-TOUCH', team, robot.rescueIn !== null, false);
      if (robot.rescueIn !== null && !this.present('P-TOUCH', team)) this.noteFree(team);
      const crossing = this.present('P-CROSS', team);
      if (crossing?.isOpen && !crossing.isDoubt && isClearlyAcross(robot)) {
        crossing.isOpen = false;
        // It began on the bumper, where no tape lies. Now nobody can doubt it.
        if (crossing.about.onBumper) crossing.about = {};
      }
    }
    for (const one of this.watched) one.isOver ||= time - one.lastSeen > goneAfter(one.rule);
  }

  /** Adds what is wrong with the picture of the end. */
  finish(state: WorldState, board: Scoreboard): void {
    this.time = state.time;
    this.isFinished = true;
    this.final = finalViolations(state, board);
  }

  /** Everything so far, in the order in which it happened. */
  get log(): readonly Violation[] {
    const during = this.watched.map((one): Violation => {
      const { rule, team, about, time, since, lastSeen, isDoubt } = one;
      const isOpen = one.isOpen || this.isBrief(one);
      const until = Math.min(lastSeen, time + LONGEST);
      // Whoever saw it as soon as it was there was right.
      const wasLater = time - since > EARLY;
      const isOurs = isOpen && !isDoubt && readingOf({ rule, ...about }) !== null;
      return {
        rule,
        ...about,
        team,
        time,
        ...(wasLater && { since }),
        until,
        ...(isOpen && { isOpen }),
        ...(isOurs && { isOurs }),
      };
    });
    return [...during, ...this.final];
  }

  /** A hit is over at once, but everybody has seen it. What lasts has to last long enough. */
  private isBrief({ rule, shownSince, lastSeen, isOver }: Watched): boolean {
    return rule !== 'P-HIT' && (isOver || this.isFinished) && lastSeen - shownSince < BRIEF;
  }

  /** What looks like a mistake and is none, however often somebody calls it. */
  get free(): readonly Violation[] {
    return this.freeRescues.map((one) => ({ rule: 'P-TOUCH', ...one }));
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
    const { team, onBumper, inLane, byPush } = event;
    const rule = event.rule as PlayPenaltyId;
    const seen = this.present(rule, team);
    const doubt = seen?.isDoubt ? seen : null;
    // A robot on the second tape has done nothing yet, whatever it does next.
    const isOther = rule === 'P-CROSS';
    if (doubt && isOther && time - doubt.time > EARLY) doubt.isOver = true;
    else if (doubt) this.watched.splice(this.watched.indexOf(doubt), 1);
    const isSlow = rule === 'P-HIT' && Math.max(...this.speeds.map(({ speed }) => speed)) < SLOW;
    const isOpen = rule === 'P-CROSS' || isSlow || readingOf(event) !== null;
    const since = doubt && !isOther ? doubt.time : time;
    const shownSince = (rule === 'P-CARRY' && this.loads[team]?.since) || since;
    const about = {
      ...(onBumper && { onBumper }),
      ...(inLane && { inLane }),
      ...(byPush && { byPush }),
    };
    this.watched.push({
      rule,
      team,
      about,
      time,
      since,
      shownSince,
      lastSeen: time,
      isDoubt: false,
      isOpen,
      isOver: false,
    });
  }

  private noteFree(team: Team): void {
    const { time } = this;
    const last = this.freeRescues.filter((one) => one.team === team).at(-1);
    if (last && time - last.until < GONE) last.until = time;
    else this.freeRescues.push({ team, time, until: time });
  }

  /** It looks like one, and the referee has not counted it. */
  private doubt(rule: PlayPenaltyId, team: Team): void {
    const { time } = this;
    this.watched.push({
      rule,
      team,
      about: {},
      time,
      since: time,
      shownSince: time,
      lastSeen: time,
      isDoubt: true,
      isOpen: true,
      isOver: false,
    });
  }

  /** `isDoubt`: when it looks like one and the referee has not counted it, it is an open one. */
  private look(rule: PlayPenaltyId, team: Team, isSeen: boolean, isDoubt = true): void {
    if (!isSeen) return;
    if (!this.present(rule, team) && isDoubt) this.doubt(rule, team);
    const present = this.present(rule, team);
    if (present) present.lastSeen = this.time;
  }

  private watchLoad(state: WorldState, team: Team, board: Scoreboard): void {
    const { time } = this;
    if (board.held(state, team).length <= MAX_CARRIED) return;
    const load = this.loads[team];
    if (load && time - load.lastSeen <= GONE) load.lastSeen = time;
    else this.loads[team] = { since: time, lastSeen: time };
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

/** The drivetrain is over the line in the middle. It may touch both tapes, and not everybody knows that. */
function isAcross({ team, footprint }: RobotState): boolean {
  const { planting, lane, bumper } = sideOf(otherTeam(team));
  return [planting, lane, bumper].some((zone) => overlaps(footprint, zone));
}

/** Behind the tapes, and not only on the bumper, which has none. */
function isClearlyAcross({ team, footprint }: RobotState): boolean {
  const { planting, lane } = CLOSED[otherTeam(team)];
  return [planting, lane].some((zone) => overlaps(footprint, grow(zone, -SEEN)));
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
