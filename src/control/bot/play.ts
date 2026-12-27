/**
 * A bot's match, one short move after the other. Before every move it looks at the field again, so
 * it can go on from any moment, whatever the other robot has done.
 */
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONTAINER_SPOTS } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
import { aimAt } from '../autopilot/carrying';
import { backOff, bringHand, follow } from '../autopilot/driving';
import { pressAll, setGrip } from '../autopilot/hand';
import type { Keys, Player } from '../autopilot/player';
import { beside, canBeTaken, inHand } from '../autopilot/sight';
import { isAcross } from './border';
import { optionsBy, type BuildingPlan } from './building-plan';
import { errandsFor, Misses, type Errand } from './errands';
import type { Mistakes } from './careless';
import type { Escape } from './escape';
import { isFallen, isSkewed } from './fallen';
import type { Guard } from './guard';
import type { Hunter } from './hunter';
import { openJobs } from './jobs';
import { isDeepInNursery, looseOnes } from './pieces';
import type { Option } from './plan';
import { rivalOf } from './rival';
import { canTopOut } from './stacks';
import { pointAhead } from './steps';
import type { Outlook } from './survey';
import type { Trouble } from './trouble';
import { wayBack, wayToGoal, type Way } from './ways';

/** How a move ended when it did not work. */
type Failure = Trouble | 'gone' | 'late' | 'nothing left' | 'no way' | 'missed' | News;
/** A reason to think again in the middle of a move. */
type News = 'hunted' | 'tempted';

/**
 * Nobody knows at the start what the other robot is up to. One that comes straight over sweeps the
 * nursery in front of it, unless this robot draws it to the containers. So it drives up to the
 * bumper, looks, and goes on over it when somebody comes. In metres from the start, straight ahead.
 */
const LOOKS_FROM = 1.2;
const DRAWS_TO = 2.1;
/** For so many seconds after its first key it looks. */
const LOOKS_FOR = 1.7;
/** A bot that takes over later than this second has nothing to open. */
const OPENING = 1;
/** Metres that it backs off from something that keeps its hand from a container. */
const AWAY = 0.2;
/** With its hand this close to the containers, along z, it could still knock over a tree. */
const AT_TREES = CONTAINER_SPOTS[0]!.position[2] + 0.2;

/** A piece that has moved this far is no longer where the driver thought, in metres. */
const MOVED = 0.02;
/** Seconds that it needs to set a load down once the hand is above the spot. */
const SETTING_DOWN = 2;
/** From a robot that is slower than this, in m/s, a piece falls straight down. */
const ROLLS = 0.2;
/** How long a move will take, it knows from the average of its last ones. */
const LAST_MOVES = 3;
/** Seconds that it expects before the first one. */
const FIRST_GUESS = 10;

const LOOK_AGAIN = 0.4;
const LONGEST_WAIT = 1.2;
/** Seconds that pushed pieces may cost while there is hope for a clean way. */
const DAMAGE = 12;
/** With a robot after it, there is no time to wait. */
const HUNTED = 30;
/** After so many seconds without a way, a piece far off or one that it had given up will do, too. */
const TRIES_AGAIN = 3;
/** For so many seconds after it was blocked it looks for a wide way. */
const BLOCKED = 20;
/** With less time than this it does not drive back any more. */
const TOO_LATE = 5;

/** What moves took the last times, in seconds. */
class MoveTimes {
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
  private readonly fetching = new MoveTimes();
  private readonly delivering = new MoveTimes();
  private readonly misses = new Misses();
  private blockedAt = -Infinity;

  constructor(
    private readonly player: Player,
    private readonly guard: Guard,
    private readonly escape: Escape,
    private readonly hunter: Hunter,
    private readonly outlook: () => Outlook,
    private readonly mistakes: Mistakes | null = null,
    private readonly plan?: BuildingPlan,
  ) {}

  *match(): Keys {
    const { player, guard, escape } = this;
    const isOpening = player.time < OPENING && rivalOf(player);
    // A bot that takes over in the middle of a match may already have something in its hand.
    if (player.own.gripClosed) yield* player.press('grip');
    yield* pressAll(player, ['carry']);
    if (isOpening) yield* this.open();
    for (;;) {
      if (this.mistakes && (yield* this.mistakes.make())) guard.reset();
      const { tick } = player.state;
      const failure = isAcross(player) ? 'across' : yield* this.move();
      guard.next();
      escape.note(failure === null || failure === 'nothing left');
      if (failure !== null) yield* this.recover(failure);
      // Whatever goes wrong, every round of this loop has to take time.
      if (player.state.tick === tick) yield* player.hold();
    }
  }

  private *open(): Keys {
    const { player, guard, hunter } = this;
    const [start, until] = [player.stand, player.time + LOOKS_FOR];
    const ahead = (way: number) =>
      follow(player, [{ to: pointAhead(start, way), backwards: false }]);
    const comes = () => (hunter.startsToCome ? 'comes' : null);
    const first = yield* guard.unless(ahead(LOOKS_FROM), comes);
    const rest = player.wait(Math.max(0, until - player.time));
    const then = first === 'comes' ? first : yield* guard.unless(rest, comes);
    if (then === 'comes') yield* guard.unless(ahead(DRAWS_TO), () => null);
  }

  private *recover(failure: Failure): Keys {
    const { escape } = this;
    if (failure === 'broken') {
      yield* escape.getRepaired();
      // It may have broken while the hand was down. From there it would push every piece away.
      return yield* pressAll(this.player, ['carry']);
    }
    if (failure === 'across') return yield* escape.goHome();
    if (failure === 'pushed') return yield* escape.stepAside();
    if (failure === 'stuck') return yield* escape.getFree();
    if (failure === 'nothing left') return yield* this.goBack();
    if (failure !== 'no way' && failure !== 'blocked') return;
    const { chase, mayPush } = this.outlook();
    if (chase || mayPush) return yield* escape.stepAside();
    if (escape.failingFor > TRIES_AGAIN) this.misses.pieces.clear();
    if (yield* escape.askForHelp(!this.hunter.isStill)) return;
    yield* this.wait();
  }

  /** Does the next thing that is worth the time. */
  private *move(): Keys<Failure | null> {
    const { player } = this;
    const start = player.time;
    const load = this.load();
    if (load.length > 0 && this.mustLetGo) return yield* this.letGo();
    const options = this.options(load);
    if (options.length === 0) return 'nothing left';
    const { nextComes } = this.hunter;
    const isLost = this.escape.failingFor > TRIES_AGAIN;
    const errands = errandsFor(player, { options, load, misses: this.misses, nextComes, isLost });
    if (errands.length === 0) {
      // It comes back to the pieces that it had given up.
      const { size } = this.misses.pieces;
      this.misses.pieces.clear();
      return size > 0 ? 'no way' : 'nothing left';
    }
    const wasBlocked = player.time - this.blockedAt < BLOCKED;
    const outlook = { ...this.outlook(), wasBlocked };
    const way = yield* wayToGoal(player, errands, outlook);
    if (!way || way.trouble > this.mostTrouble) return 'no way';
    const { option } = way.goal;
    const isTaking = option.do === 'take' || option.do === 'tidy';
    // Whoever is chased all of a sudden needs another plan.
    const isNews = (): News | null => {
      if (this.mistakes?.isTempted) return 'tempted';
      return !outlook.chase && this.hunter.isHunting ? 'hunted' : null;
    };
    const failure = yield* isTaking ? this.take(way, isNews) : this.setDown(way, load, isNews);
    // Next time something else is worth a try first.
    const isElusive = failure === 'gone' && option.do === 'tidy';
    if (failure === 'missed' || failure === 'blocked' || isElusive) this.misses.note(way.goal);
    if (failure === 'blocked') this.blockedAt = player.time;
    if (failure === null && option.do === 'take') this.fetching.note(player.time - start);
    if (failure === null && option.do === 'set down') this.delivering.note(player.time - start);
    return failure;
  }

  /** Seconds that everything may cost that goes wrong on a way. */
  private get mostTrouble(): number {
    const { isHunting, isStill } = this.hunter;
    if (isHunting) return HUNTED;
    // It may get better when it waits, unless nobody moves. But nobody waits for ever.
    return (isStill ? this.timeLeft / 2 : DAMAGE) * (1 + this.escape.failingFor);
  }

  private options(load: readonly PieceState[]): Option[] {
    const { player } = this;
    const stack = load.map(({ kind }) => kind);
    return optionsBy(this.plan, {
      jobs: load.some(isSkewed) ? [] : openJobs(player, stack),
      load: stack,
      supply: player.state.pieces.filter(canBeTaken).map(({ kind }) => kind),
      loose: looseOnes(player).length,
      nextComes: this.hunter.nextComes,
      capacity: player.robot.capacity,
      canTopOut: canTopOut(player.robot),
      timeLeft: this.timeLeft,
      fetching: this.fetching.average,
      delivering: this.delivering.average,
    });
  }

  /** What hangs in the hand, from the bottom up. */
  private load(): PieceState[] {
    const held = inHand(this.player);
    return this.player.state.pieces
      .filter(({ id }) => held.has(id))
      .sort((a, b) => a.position[1] - b.position[1]);
  }

  private get timeLeft(): number {
    return MATCH_SECONDS - this.player.time;
  }

  /** No load gets into a container any more. In the nursery it may lie anywhere: the hand opens. */
  private get mustLetGo(): boolean {
    return this.timeLeft < this.delivering.average && isDeepInNursery(this.player);
  }

  private *letGo(): Keys<Failure | null> {
    const { player } = this;
    while (Math.hypot(player.own.velocity[0], player.own.velocity[2]) > ROLLS) yield* player.hold();
    if (isDeepInNursery(player)) yield* setGrip(player, false);
    return null;
  }

  private *take(way: Way<Errand>, isNews: () => News | null): Keys<Failure | null> {
    const { player } = this;
    const { press, spot, pick } = way.goal;
    const { id, position } = pick!.piece;
    const isGone = this.guard.later(() => !this.isStillThere(pick!.piece));
    // Somebody may have touched the piece on the way.
    const target = (): Vec2 => {
      const now = player.state.pieces[id]!.position;
      return [spot[0] + now[0] - position[0], spot[1] + now[2] - position[2]];
    };
    const job = this.bring(way, target);
    const arrival = yield* this.guard.unless(job, () => (isGone() ? 'gone' : isNews()));
    if (typeof arrival === 'string') return arrival;
    const failure = arrival ? yield* this.work(press) : null;
    if (failure) return failure;
    return inHand(player).has(id) ? null : 'missed';
  }

  private *setDown(
    way: Way<Errand>,
    load: readonly PieceState[],
    isNews: () => News | null,
  ): Keys<Failure | null> {
    const { player } = this;
    const isPutBack = way.goal.option.do === 'put back';
    const isTooLate = () => (isPutBack ? this.mustLetGo : this.timeLeft < SETTING_DOWN);
    const isLate = () => (isTooLate() ? 'late' : isNews());
    const job = this.bring(way, () => way.goal.spot);
    const arrival = yield* this.guard.unless(job, isLate);
    if (typeof arrival === 'string') return arrival;
    if (this.load().length < load.length) return 'gone';
    if (!arrival) {
      yield* backOff(player, AWAY);
      return 'missed';
    }
    const failure = yield* this.work(way.goal.press);
    if (failure) return failure;
    this.misses.places.clear();
    return null;
  }

  /** Works with the hand, unless it breaks. Everything else can wait for so long. */
  private *work(press: Errand['press']): Keys<Failure | null> {
    const job = pressAll(this.player, press);
    const isBroken = (trouble: Trouble) => trouble === 'broken';
    return (yield* this.guard.unless<void, never>(job, () => null, isBroken)) ?? null;
  }

  /** Drives until the hand is above the spot. */
  private *bring({ legs, goal }: Way<Errand>, spot: () => Vec2): Keys<boolean> {
    const { player } = this;
    yield* setGrip(player, this.load().length > 0);
    if (!(yield* follow(player, legs))) return false;
    return yield* bringHand(player, aimAt(player, spot()), goal.reach);
  }

  /** Nothing is left that it could do in time. So it drives back to its start and stays there. */
  private *goBack(): Keys {
    const { player, guard } = this;
    const way = this.timeLeft > TOO_LATE ? yield* wayBack(player, this.outlook()) : null;
    if (way) yield* guard.unless(follow(player, way), () => null);
    else yield* this.wait();
  }

  /** Nothing can be done now. It waits, but away from its trees and from the other robot. */
  private *wait(): Keys {
    const { player, escape } = this;
    if (player.own.toolPoint[2] < AT_TREES) yield* backOff(player, AWAY);
    yield* player.wait(Math.min(LONGEST_WAIT, LOOK_AGAIN + escape.failingFor / 4));
    if (escape.isInTheWay) yield* escape.stepAside();
  }

  private isStillThere({ id, position }: PieceState): boolean {
    const now = this.player.state.pieces[id]!;
    const canTake = canBeTaken(now) || isFallen(now);
    return canTake && beside(now, position[0], position[2]) < MOVED;
  }
}
