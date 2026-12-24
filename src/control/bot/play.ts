/**
 * A bot's match, one short move after the other. Before every move it looks at the field again, so
 * it can go on from any moment, whatever the other robot has done.
 */
import type { PieceState } from '../../sim/types';
import type { PieceKind } from '../../spec/pieces';
import { CONTAINER_SPOTS } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
import { aimAt } from '../autopilot/carrying';
import { backOff, bringHand, follow, type Leg } from '../autopilot/driving';
import { pressAll, setGrip } from '../autopilot/hand';
import type { Keys, Player } from '../autopilot/player';
import { beside, canBeTaken, inHand, looseOnOwnSide } from '../autopilot/sight';
import { firstPose, takeOne } from '../autopilot/trips';
import type { Vec2 } from '../../shared/math';
import type { Escape } from './escape';
import type { Guard } from './guard';
import { openJobs, type Job } from './jobs';
import { freeSpots, MISSED, piecesWorthTaking } from './pieces';
import { decide, MANY, nextKind } from './plan';
import { canTopOut, setDownOn, takeWith, type Stack } from './stacks';
import { fallenInLane, goalsToSweep } from './tidy';
import type { Trouble } from './trouble';
import { toTheEnd, wayToGoal, type Goal } from './ways';

/** How a move ended when it did not work. */
type Failure = Trouble | 'gone' | 'late' | 'no way';

/** Seconds of detour for each place that it would rather have than the next one. */
const ORDER_COUNTS = 1.5;
/** Metres that it backs off from something that keeps its hand from a container. */
const AWAY = 0.2;
/** With its hand this close to the containers, along z, it could still knock over a tree. */
const AT_TREES = CONTAINER_SPOTS[0]!.position[2] + 0.2;
/** After this many misses in a row it puts everything back and begins again. */
const TRIES = 4;

/** A piece that has moved this far is no longer where the driver thought, in metres. */
const MOVED = 0.02;
/** Seconds that it needs to set a load down once the hand is above the spot. */
const SETTING_DOWN = 2;
/** How long a move will take, it knows from the average of its last ones. */
const LAST_MOVES = 3;
/** Seconds that it expects before the first one. */
const FIRST_GUESS = 10;

const LOOK_AGAIN = 0.4;
const LONGEST_WAIT = 1.2;
/** Seconds that pushed pieces may cost while there is hope for a clean way. */
const DAMAGE = 12;
/** After this many times without a way it tries short moves. */
const PATIENCE = 2;
/** After this many times without a way it rocks back and forth instead. */
const HOPELESS = 6;

/** What moves took the last times, in seconds. */
class Pace {
  private readonly took = Array.from({ length: LAST_MOVES }, () => FIRST_GUESS);

  note(seconds: number): void {
    this.took.push(seconds);
    this.took.shift();
  }

  get average(): number {
    return this.took.reduce((sum, seconds) => sum + seconds, 0) / LAST_MOVES;
  }
}

export class Play {
  private readonly fetching = new Pace();
  private readonly delivering = new Pace();
  private readonly sweeping = new Pace();
  /** Pieces that it could not take since the last success: it tries another one first. */
  private readonly missed = new Set<number>();
  /** Places in the containers that it could not reach since the last success. */
  private readonly unreached = new Set<number>();
  /** How often in a row it has not found a way. */
  private noWay = 0;

  constructor(
    private readonly player: Player,
    private readonly guard: Guard,
    private readonly escape: Escape,
  ) {}

  *match(): Keys {
    const { player, escape, guard } = this;
    // A bot that takes over in the middle of a match may already have something in its hand.
    if (player.own.gripClosed) yield* player.press('grip');
    yield* pressAll(player, ['carry']);
    for (;;) {
      const { tick } = player.state;
      const failure = yield* this.move();
      guard.next();
      this.noWay = failure === 'no way' ? this.noWay + 1 : failure === null ? 0 : this.noWay;
      if (failure === 'pushed') yield* escape.stepAside();
      else if (failure === 'stuck' || this.noWay > HOPELESS) {
        this.noWay = 0;
        yield* escape.getFree();
      } else if (failure === 'no way' || failure === 'late') {
        const isOut = this.noWay >= PATIENCE && (yield* escape.manoeuvre());
        if (!isOut) yield* this.wait();
      }
      // Whatever goes wrong, every round of this loop has to take time.
      if (player.state.tick === tick) yield* player.hold();
    }
  }

  /** Does the next thing that is worth the time. */
  private *move(): Keys<Failure | null> {
    const { player } = this;
    const held = this.load();
    const load = held.map(({ kind }) => kind);
    const jobs = openJobs(player, load);
    const plan = decide({
      jobs,
      load,
      supply: player.state.pieces.filter(canBeTaken).map(({ kind }) => kind),
      loose: this.loose().map(({ kind }) => kind),
      capacity: player.robot.capacity,
      canTopOut: canTopOut(player.robot),
      timeLeft: this.timeLeft,
      fetching: this.fetching.average,
      delivering: this.delivering.average,
      fallen: this.fallen().length,
      sweeping: this.sweeping.average,
    });
    const start = player.time;
    if (plan.do === 'build') {
      const { from, to } = plan.job;
      if (load.length < to - from) return yield* this.fetch(nextKind(plan.job, load), load);
      const same = jobs.filter((job) => job.from === from && job.to === to);
      const failure = yield* this.deliver(same, load);
      if (failure === null) this.delivering.note(player.time - start);
      return failure;
    }
    if (plan.do === 'clean') return yield* this.fetch(plan.kind, load);
    if (plan.do === 'sweep') return yield* this.sweep();
    if (plan.do === 'put back') return yield* this.putBack(held);
    // There is time to try again what has not worked before.
    this.missed.clear();
    return 'late';
  }

  /** What hangs in the hand, from the bottom up. */
  private load(): PieceState[] {
    const held = inHand(this.player);
    return this.player.state.pieces
      .filter(({ id }) => held.has(id))
      .sort((a, b) => a.position[1] - b.position[1]);
  }

  private loose(): PieceState[] {
    return looseOnOwnSide(this.player).filter(({ id }) => !this.missed.has(id));
  }

  private fallen(): PieceState[] {
    return fallenInLane(this.player).filter(({ id }) => !this.missed.has(id));
  }

  private get timeLeft(): number {
    return MATCH_SECONDS - this.player.time;
  }

  /** The longer it finds no clean way, the more pieces it would push rather than wait. */
  private get damage(): number {
    return DAMAGE * (1 + this.noWay);
  }

  private *fetch(kind: PieceKind, load: Stack): Keys<Failure | null> {
    const { player, missed } = this;
    const start = player.time;
    yield* setGrip(player, load.length > 0);
    const { press } = takeWith(player.robot, load, kind);
    const pose = firstPose(press);
    const reach = player.shape.reach(pose);
    const hand = player.shape.hand(pose);
    const wanted = piecesWorthTaking(player, kind, missed);
    const loose = new Set(this.loose().map(({ id }) => id));
    // Loose pieces come first: they cost points, and a fourth one costs many.
    const own = loose.size < MANY ? [] : wanted.filter(({ piece }) => loose.has(piece.id));
    const goals = (own.length > 0 ? own : wanted).map(({ piece, extra }): Goal => ({
      spot: spotOf(piece),
      reach,
      extra,
      pick: { piece, hand },
    }));
    const way = yield* wayToGoal(player, goals, this.damage);
    if (!way) {
      for (const { piece } of own) missed.add(piece.id);
      return own.length > 0 ? 'gone' : 'no way';
    }
    const { piece } = way.goal.pick!;
    const isGone = this.guard.later(() => !this.isStillThere(piece));
    const failure = yield* this.guard.unless(this.approach(way.legs, piece, reach), () =>
      isGone() ? 'gone' : null,
    );
    if (typeof failure === 'string') return failure;
    if (failure) yield* pressAll(player, press);
    if (inHand(player).has(piece.id)) {
      missed.clear();
      this.fetching.note(player.time - start);
      return null;
    }
    missed.add(piece.id);
    if (missed.size % TRIES === 0 && this.load().length > 0)
      return yield* this.putBack(this.load());
    return null;
  }

  /** Pushes a fallen piece back into the nursery. One that will not go it leaves for later. */
  private *sweep(): Keys<Failure | null> {
    const { player } = this;
    const start = player.time;
    const pieces = this.fallen();
    const way = yield* wayToGoal(player, goalsToSweep(player, pieces), this.damage);
    const target = way?.goal.push?.id;
    if (!way || target === undefined) {
      for (const { id } of pieces) this.missed.add(id);
      return null;
    }
    const drive = follow(player, toTheEnd(way, player.stand));
    const failure = yield* this.guard.unless<boolean, never>(drive, () => null);
    if (this.fallen().some(({ id }) => id === target)) this.missed.add(target);
    else this.sweeping.note(player.time - start);
    return typeof failure === 'string' ? failure : null;
  }

  private *approach(legs: readonly Leg[], { id }: PieceState, reach: number): Keys<boolean> {
    const { player } = this;
    if (!(yield* follow(player, legs))) return false;
    return yield* bringHand(player, aimAt(player, spotOf(player.state.pieces[id]!)), reach);
  }

  private *deliver(jobs: readonly Job[], load: Stack): Keys<Failure | null> {
    const { player } = this;
    const press = setDownOn(jobs[0]!.from);
    const reach = player.shape.reach(firstPose(press));
    const goals = jobs.map(({ spot, place }, i) => {
      const extra = ORDER_COUNTS * i + (this.unreached.has(place) ? MISSED : 0);
      return { place, spot, reach, extra };
    });
    const way = yield* wayToGoal(player, goals, this.damage);
    if (!way) return 'no way';
    const isLate = () => (this.timeLeft < SETTING_DOWN ? 'late' : null);
    const arrival = yield* this.guard.unless(this.bring(way.legs, way.goal.spot, reach), isLate);
    if (typeof arrival === 'string') return arrival;
    if (this.load().length < load.length) return null;
    if (!arrival) {
      this.unreached.add(goals.find(({ spot }) => spot === way.goal.spot)!.place);
      yield* backOff(player, AWAY);
      return null;
    }
    yield* pressAll(player, press);
    this.unreached.clear();
    return null;
  }

  private *bring(legs: readonly Leg[], spot: Vec2, reach: number): Keys<boolean> {
    const { player } = this;
    if (!(yield* follow(player, legs))) return false;
    yield* setGrip(player, true);
    return yield* bringHand(player, aimAt(player, spot), reach);
  }

  /** Sets the load down in the nursery, where it costs nothing and can be taken again. */
  private *putBack(load: readonly PieceState[]): Keys<Failure | null> {
    const { player } = this;
    const [lowest] = load;
    if (!lowest) return null;
    const pose = firstPose(takeOne(lowest.kind).press);
    const pick = { piece: lowest, hand: player.shape.hand(pose) };
    const reach = player.shape.reach(pose);
    const goals = freeSpots(player).map((spot): Goal => ({ spot, reach, extra: 0, pick }));
    const way = yield* wayToGoal(player, goals, this.damage);
    if (!way) return 'no way';
    const job = this.bring(way.legs, way.goal.spot, reach);
    const arrival = yield* this.guard.unless<boolean, never>(job, () => null);
    if (typeof arrival === 'string') return arrival;
    if (arrival) yield* pressAll(player, [pose, 'grip', 'carry']);
    return null;
  }

  /** Nothing can be done now. It waits, but away from its trees and from the other robot. */
  private *wait(): Keys {
    const { player, escape } = this;
    if (player.own.toolPoint[2] < AT_TREES) yield* backOff(player, AWAY);
    yield* player.wait(Math.min(LONGEST_WAIT, LOOK_AGAIN * (1 + this.noWay)));
    if (escape.isInTheWay) yield* escape.stepAside();
  }

  private isStillThere({ id, position }: PieceState): boolean {
    const now = this.player.state.pieces[id]!;
    return canBeTaken(now) && beside(now, position[0], position[2]) < MOVED;
  }
}

const spotOf = ({ position: [x, , z] }: PieceState): Vec2 => [x, z];
