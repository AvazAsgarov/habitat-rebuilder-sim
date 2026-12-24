/**
 * A bot's match, one short move after the other. Before every move it looks at the field again, so
 * it can go on from any moment, whatever the other robot has done.
 */
import type { RobotDefinition } from '../../robots/types';
import type { PieceState } from '../../sim/types';
import { MATCH_SECONDS } from '../../spec/rules';
import { aimAt } from '../autopilot/carrying';
import { backOff, bringHand, follow, type Leg } from '../autopilot/driving';
import { pressAll, putDown, setGrip } from '../autopilot/hand';
import type { Keys, Player } from '../autopilot/player';
import { beside, canBeTaken, inHand, lyingAround, looseOnOwnSide } from '../autopilot/sight';
import { firstPose, takeOne, tripsOf, type Take, type Trip } from '../autopilot/trips';
import { sideAt } from '../../rules/zones';
import type { Vec2 } from '../../shared/math';
import type { Caution } from './caution';
import { fits, openJobs, type Job } from './jobs';
import { gapToRival, rivalNear } from './rival';
import type { SkillLevel } from './skills';
import type { Trouble, TroubleWatch } from './trouble';
import { wayAside, wayToGoal, type Goal } from './ways';

/** How a move ended when it did not work. */
type Failure = Trouble | 'gone' | 'late' | 'no way';

/** A loose piece on the own side costs 50 points at the end: taking it is worth a detour. */
const CLEANING = 8;
/** Seconds that it would rather drive than try again what has just not worked. */
const MISSED = 10;
/** Metres that it backs off from something that keeps its hand from a container. */
const AWAY = 0.2;
/** The other robot is about to take a piece this close to its hand, in metres. */
const THEIRS = 0.3;
const TAKEN = 6;
/** Seconds for each metre deeper in the nursery: from there the next ways are longer, too. */
const DEEP = 0.7;
const LANE = 1;
/** Pieces that it thinks about, the nearest ones. */
const CHOICE = 9;
/** After this many misses in a row it lets go of everything and begins the trip again. */
const TRIES = 4;

/** A piece that has moved this far is no longer where the driver thought, in metres. */
const MOVED = 0.02;
/** Seconds that it needs to set a load down once the hand is above the spot. */
const SETTING_DOWN = 2;
/** Seconds to fetch one loose piece from the own side at the end. */
const TIDY_SECONDS = 6;
/** A new trip starts when as much time is left as its moves took on average the last times. */
const LAST_MOVES = 3;

const LOOK_AGAIN = 0.4;
const LONGEST_WAIT = 1.2;
/** Seconds that pushed pieces may cost while there is hope for a clean way. */
const DAMAGE = 12;
/** After this many times without a way it rocks back and forth instead. */
const HOPELESS = 6;
/** Seconds that it waits aside to let the other robot pass. */
const LET_PASS = 0.6;
/** Closer than this it is in the way of the other robot. */
const IN_THE_WAY = 0.15;
/** Seconds of trying to get free, one movement after the other. */
const ATTEMPT = 0.8;
/** With less time left a rescue is not worth its price. */
const LAST_RESCUE = 25;
/** Seconds until the next one. A robot that is caught again and again saves its points. */
const NEXT_RESCUE = 60;

/** What moves took the last times, in seconds. */
class Pace {
  private readonly took: number[] = [];

  note(seconds: number): void {
    this.took.push(seconds);
    if (this.took.length > LAST_MOVES) this.took.shift();
  }

  get average(): number {
    return this.took.reduce((sum, seconds) => sum + seconds, 0) / LAST_MOVES;
  }
}

export class Play {
  /** Asks the team for a rescue in this step. */
  rescue = false;
  private readonly trips: readonly Trip[];
  private readonly fetching = new Pace();
  private readonly delivering = new Pace();
  /** Pieces that it could not take since the last success: it tries another one first. */
  private readonly missed = new Set<number>();
  /** Places in the containers that it could not reach since the last success. */
  private readonly unreached = new Set<number>();
  /** How often in a row it has not found a way, and how often it could not get off another robot. */
  private noWay = 0;
  private pinned = 0;
  private rescuedAt = -Infinity;

  constructor(
    robot: RobotDefinition,
    private readonly player: Player,
    private readonly skill: SkillLevel,
    private readonly caution: Caution,
    private readonly watch: TroubleWatch,
  ) {
    this.trips = tripsOf(robot);
  }

  *match(): Keys {
    const { player } = this;
    // A bot that takes over in the middle of a match may already have something in its hand.
    if (player.own.gripClosed) yield* player.press('grip');
    yield* pressAll(player, ['carry']);
    for (;;) {
      const { tick } = player.state;
      const failure = yield* this.move();
      this.caution.blockedSince = null;
      this.noWay = failure === 'no way' ? this.noWay + 1 : failure === null ? 0 : this.noWay;
      if (failure === 'pushed') yield* this.stepAside();
      else if (failure === 'stuck' || this.noWay > HOPELESS) yield* this.getFree();
      else if (failure === 'no way' || failure === 'late') yield* this.wait();
      // Whatever goes wrong, every round of this loop has to take time.
      if (player.state.tick === tick) yield* player.hold();
    }
  }

  /** Fetches one piece or brings the load to a container. */
  private *move(): Keys<Failure | null> {
    const { player } = this;
    const load = this.load();
    const jobs = openJobs(player, this.trips).filter(({ trip }) => fits(load, trip));
    const job = jobs[0];
    if (!job) {
      if (load.length > 0) yield* putDown(player);
      else return yield* this.tidyUp();
      return null;
    }
    if (!this.hasTimeFor(job.trip, load)) return load.length > 0 ? 'late' : yield* this.tidyUp();
    const start = player.time;
    if (load.length === job.trip.takes.length) {
      const failure = yield* this.deliver(jobs.filter(({ trip }) => trip === job.trip));
      if (failure === null) this.delivering.note(player.time - start);
      return failure;
    }
    yield* setGrip(player, job.trip.closed[load.length]!);
    const failure = yield* this.fetch(job.trip.takes[load.length]!);
    if (failure === null) this.fetching.note(player.time - start);
    return failure;
  }

  private load(): PieceState[] {
    const held = inHand(this.player);
    return this.player.state.pieces.filter(({ id }) => held.has(id));
  }

  private get timeLeft(): number {
    return MATCH_SECONDS - this.player.time;
  }

  /** The longer it finds no clean way, the more pieces it would push rather than wait. */
  private get damage(): number {
    return DAMAGE * (1 + this.noWay);
  }

  private hasTimeFor({ takes }: Trip, load: readonly PieceState[]): boolean {
    const missing = takes.length - load.length;
    return this.timeLeft > missing * this.fetching.average + this.delivering.average;
  }

  private *fetch(take: Take): Keys<Failure | null> {
    const { player, missed } = this;
    const pose = firstPose(take.press);
    const reach = player.shape.reach(pose);
    const hand = player.shape.hand(pose);
    const goals = this.piecesFor(take).map(({ piece, extra }): Goal => ({
      spot: spotOf(piece),
      reach,
      extra,
      pick: { piece, hand },
    }));
    const way = yield* wayToGoal(player, goals, this.damage);
    if (!way) return goals.length > 0 ? 'no way' : 'late';
    const { piece } = way.goal.pick!;
    const isGone = this.later(() => !this.isStillThere(piece));
    const failure = yield* this.unless(this.approach(way.legs, piece, reach), () =>
      isGone() ? 'gone' : null,
    );
    if (typeof failure === 'string') return failure;
    if (failure) yield* pressAll(player, take.press);
    if (inHand(player).has(piece.id)) {
      missed.clear();
      return null;
    }
    missed.add(piece.id);
    if (missed.size % TRIES === 0 && inHand(player).size > 0) yield* putDown(player);
    return null;
  }

  private *approach(legs: readonly Leg[], { id }: PieceState, reach: number): Keys<boolean> {
    const { player } = this;
    yield* follow(player, legs);
    return yield* bringHand(player, aimAt(player, spotOf(player.state.pieces[id]!)), reach);
  }

  /** Pieces of the right kind, the most promising first. */
  private piecesFor({ kind }: Take): { piece: PieceState; extra: number }[] {
    const { state, team, stand } = this.player;
    const rival = rivalNear(this.player, Infinity);
    const inwards = team === 'blue' ? -1 : 1;
    return lyingAround(state)
      .filter((piece) => piece.kind === kind && canBeTaken(piece))
      .map((piece) => {
        const [x, , z] = piece.position;
        const owner = sideAt(x, z);
        let extra = owner === team ? -CLEANING : DEEP * Math.max(0, LANE - inwards * x);
        if (this.missed.has(piece.id)) extra += MISSED;
        const [hx, , hz] = rival?.robot.toolPoint ?? [Infinity, 0, 0];
        if (Math.hypot(x - hx, z - hz) < THEIRS) extra += TAKEN;
        return { piece, extra, far: extra + beside(piece, stand.x, stand.z) };
      })
      .sort((a, b) => a.far - b.far)
      .slice(0, CHOICE);
  }

  private *deliver(jobs: readonly Job[]): Keys<Failure | null> {
    const { player } = this;
    const { trip } = jobs[0]!;
    const pose = firstPose(trip.place.press);
    const reach = player.shape.reach(pose);
    const goals = jobs.map(({ spot, place }, i) => {
      const extra = ORDER_COUNTS * i + (this.unreached.has(place) ? MISSED : 0);
      return { place, spot, reach, extra };
    });
    const way = yield* wayToGoal(player, goals, this.damage);
    if (!way) return 'no way';
    const before = this.load().length;
    const isLate = () => (this.timeLeft < SETTING_DOWN ? 'late' : null);
    const arrival = yield* this.unless(this.bring(way.legs, trip, way.goal.spot, reach), isLate);
    if (typeof arrival === 'string') return arrival;
    if (this.load().length < before) return null;
    if (!arrival) {
      this.unreached.add(goals.find(({ spot }) => spot === way.goal.spot)!.place);
      yield* backOff(player, AWAY);
      return null;
    }
    yield* pressAll(player, trip.place.press);
    this.unreached.clear();
    return null;
  }

  private *bring(
    legs: readonly Leg[],
    { takes, closed }: Trip,
    spot: Vec2,
    reach: number,
  ): Keys<boolean> {
    const { player } = this;
    yield* follow(player, legs);
    yield* setGrip(player, closed[takes.length]!);
    return yield* bringHand(player, aimAt(player, spot), reach);
  }

  /** A loose piece on the own side costs points at the end, one in the hand does not. */
  private *tidyUp(): Keys<Failure | null> {
    const [piece] = looseOnOwnSide(this.player);
    if (!piece || this.timeLeft < TIDY_SECONDS) return 'late';
    yield* setGrip(this.player, false);
    return yield* this.fetch(takeOne(piece.kind));
  }

  /** Nothing can be done now. It waits, but not in the way of the other robot. */
  private *wait(): Keys {
    yield* this.player.wait(Math.min(LONGEST_WAIT, LOOK_AGAIN * (1 + this.noWay)));
    if (gapToRival(this.player) < IN_THE_WAY) yield* this.stepAside();
  }

  /** Makes room for the other robot and lets it pass. */
  private *stepAside(): Keys {
    const { player, watch } = this;
    const { x, z } = player.stand;
    const way = yield* wayAside(player);
    watch.reset();
    if (way) yield* this.unless(follow(player, way), () => null, isInTheWay);
    const isFree = Math.hypot(player.stand.x - x, player.stand.z - z) > FREE;
    this.pinned = isFree ? 0 : this.pinned + 1;
    if (this.pinned > HOPELESS) yield* this.callForHelp();
    else yield* player.wait(LET_PASS);
  }

  /** Rocks back and forth, and asks for help when that does not work. */
  private *getFree(): Keys {
    const { player, watch } = this;
    const start = player.stand;
    this.noWay = 0;
    for (const keys of WRIGGLE) {
      const end = player.time + ATTEMPT;
      while (player.time < end) yield* player.hold(...keys);
      if (Math.hypot(player.stand.x - start.x, player.stand.z - start.z) > FREE) {
        yield* player.wait(LOOK_AGAIN);
        watch.reset();
        return;
      }
    }
    watch.reset();
    yield* this.callForHelp();
  }

  /** The team lifts the robot free, for the price of a rescue. */
  private *callForHelp(): Keys {
    const { player } = this;
    this.pinned = 0;
    const isTooSoon = player.time - this.rescuedAt < NEXT_RESCUE;
    if (this.timeLeft < LAST_RESCUE || isTooSoon) return yield* player.wait(LET_PASS);
    this.rescuedAt = player.time;
    this.rescue = true;
    yield* player.hold();
    this.rescue = false;
    do yield* player.hold();
    while (player.own.rescueIn !== null);
  }

  private isStillThere({ id, position }: PieceState): boolean {
    const now = this.player.state.pieces[id]!;
    return canBeTaken(now) && beside(now, position[0], position[2]) < MOVED;
  }

  /** True once something has been so for as long as this driver needs to notice it. */
  private later(isSo: () => boolean): () => boolean {
    let since: number | null = null;
    return () => {
      if (!isSo()) since = null;
      else since ??= this.player.time;
      return since !== null && this.player.time - since > this.skill.notices;
    };
  }

  /** Does a job until it is done, or until something makes it pointless. */
  private *unless<Result>(
    job: Keys<Result>,
    stop: () => Failure | null,
    matters: (trouble: Trouble) => boolean = () => true,
  ): Keys<Result | Failure> {
    for (;;) {
      const trouble = this.trouble();
      if (trouble && matters(trouble)) return trouble;
      const failure = stop();
      if (failure) return failure;
      const step = job.next();
      if (step.done) return step.value;
      yield step.value;
    }
  }

  private trouble(): Trouble | null {
    const { caution, watch, player, skill } = this;
    const { blockedSince } = caution;
    if (blockedSince !== null && player.time - blockedSince > skill.notices) return 'blocked';
    if (watch.isStuck) return 'stuck';
    return watch.isPushed ? 'pushed' : null;
  }
}

/** Seconds of detour for each place that it would rather have than the next one. */
const ORDER_COUNTS = 1.5;
/** It is free when it has got this far, in metres. */
const FREE = 0.08;
const WRIGGLE = [
  ['back'],
  ['forward'],
  ['back', 'left'],
  ['forward', 'right'],
  ['back', 'right'],
  ['forward', 'left'],
] as const;

/** A robot that drives away from another one may still touch it for a while. */
const isInTheWay = (trouble: Trouble): boolean => trouble !== 'pushed';

const spotOf = ({ position: [x, , z] }: PieceState): Vec2 => [x, z];
