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
import type { Keys, Player, Stand } from '../autopilot/player';
import { beside, canBeTaken, inHand } from '../autopilot/sight';
import { isAcross } from './border';
import { errandsFor, Misses, type Errand } from './errands';
import type { Escape } from './escape';
import { isFallen, isSkewed } from './fallen';
import type { Guard } from './guard';
import type { Hunter } from './hunter';
import { openJobs } from './jobs';
import { looseOnes } from './pieces';
import { optionsIn, type Option } from './plan';
import { rivalOf } from './rival';
import { canTopOut } from './stacks';
import { pointAhead } from './steps';
import type { Outlook } from './survey';
import type { Trouble } from './trouble';
import { wayToGoal, type Way } from './ways';

/** How a move ended when it did not work. */
type Failure = Trouble | 'gone' | 'late' | 'no way' | 'missed' | 'hunted';

/**
 * Nobody knows at the start what the other robot is up to. One that comes straight over sweeps the
 * nursery in front of it, unless this robot draws it to the containers. So it drives up to the
 * bumper, looks, and goes on over it when somebody comes. In metres from the start, straight ahead.
 */
const LOOKS_FROM = 1.2;
const DRAWS_TO = 2.1;
/** Up to this second of the match it looks. A bot that takes over later has nothing to open. */
const LOOKS_UNTIL = 2.1;
const OPENING = 1;
/** Closer than this it is still in the same place, in metres. */
const SAME_PLACE = 0.05;
/** Metres that it backs off from something that keeps its hand from a container. */
const AWAY = 0.2;
/** With its hand this close to the containers, along z, it could still knock over a tree. */
const AT_TREES = CONTAINER_SPOTS[0]!.position[2] + 0.2;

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
/** With a robot after it, there is no time to wait. */
const HUNTED = 30;
/** After so many times without a way it tries short moves, and again after as many more. */
const SHORT_MOVES = 3;
/** Then a piece that it had given up is better than none. */
const TRY_AGAIN = 3;
/**
 * After so many times it asks for help: soon when it cannot turn and nobody moves, later when the
 * other robot may still make room. A robot that can turn is not held, so help is the last resort.
 */
const PATIENCE = { held: 4, waiting: 7, free: 14 } as const;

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
  private readonly misses = new Misses();
  /** How often in a row it has not found a way. */
  private noWay = 0;

  constructor(
    private readonly player: Player,
    private readonly guard: Guard,
    private readonly escape: Escape,
    private readonly hunter: Hunter,
    private readonly outlook: () => Outlook,
  ) {}

  *match(): Keys {
    const { player, guard } = this;
    // A bot that takes over in the middle of a match may already have something in its hand.
    if (player.own.gripClosed) yield* player.press('grip');
    yield* pressAll(player, ['carry']);
    if (rivalOf(player) && player.time < OPENING) yield* this.open();
    for (;;) {
      const { stand, state } = player;
      const outcome = isAcross(player) ? 'across' : yield* this.move();
      guard.next();
      // To try the same again from the same place leads nowhere.
      const failure = outcome === 'blocked' && !this.hasLeft(stand) ? 'no way' : outcome;
      if (failure === null) this.noWay = 0;
      else yield* this.recover(failure);
      // Whatever goes wrong, every round of this loop has to take time.
      if (player.state.tick === state.tick) yield* player.hold();
    }
  }

  private hasLeft({ x, z }: Stand): boolean {
    const { stand } = this.player;
    return Math.hypot(stand.x - x, stand.z - z) > SAME_PLACE;
  }

  private *open(): Keys {
    const { player, guard, hunter } = this;
    const start = player.stand;
    const ahead = (way: number) =>
      follow(player, [{ to: pointAhead(start, way), backwards: false }]);
    const comes = () => (hunter.startsToCome ? 'comes' : null);
    const first = yield* guard.unless(ahead(LOOKS_FROM), comes);
    const rest = player.wait(Math.max(0, LOOKS_UNTIL - player.time));
    const then = first === 'comes' ? first : yield* guard.unless(rest, comes);
    if (then === 'comes') yield* guard.unless(ahead(DRAWS_TO), () => null);
  }

  private *recover(failure: Failure): Keys {
    const { escape } = this;
    if (failure === 'broken') return yield* escape.getRepaired();
    if (failure === 'across') return yield* escape.goHome();
    if (failure === 'pushed') return yield* escape.stepAside();
    if (failure === 'stuck') return yield* escape.getFree();
    if (failure === 'late') return yield* this.wait();
    if (failure !== 'no way') return;
    const { chase, mayPush } = this.outlook();
    if (chase || mayPush) return yield* escape.stepAside();
    this.noWay += 1;
    if (this.noWay >= TRY_AGAIN) this.misses.pieces.clear();
    if (this.noWay >= this.patience && escape.mayCall()) {
      yield* escape.callForHelp();
      // It stands somewhere else now, so it starts anew.
      this.noWay = 0;
      return;
    }
    const isOut = this.noWay % SHORT_MOVES === 0 && (yield* escape.manoeuvre());
    if (!isOut) yield* this.wait();
  }

  private get patience(): number {
    if (!this.escape.isHeld) return PATIENCE.free;
    return this.hunter.isStill ? PATIENCE.held : PATIENCE.waiting;
  }

  /** Does the next thing that is worth the time. */
  private *move(): Keys<Failure | null> {
    const { player } = this;
    const start = player.time;
    const load = this.load();
    const options = this.options(load);
    if (options.length === 0) return 'late';
    const { nextComes } = this.hunter;
    const errands = errandsFor(player, { options, load, misses: this.misses, nextComes });
    // With nothing else left, it comes back to the pieces that it had given up.
    if (errands.length === 0) this.misses.pieces.clear();
    const outlook = this.outlook();
    const way = yield* wayToGoal(player, errands, outlook);
    if (!way || way.trouble > this.mostTrouble) return 'no way';
    const { option } = way.goal;
    const isTaking = option.do === 'take' || option.do === 'tidy';
    // Whoever is chased all of a sudden needs another plan.
    const isNews = () => (!outlook.chase && this.hunter.isHunting ? 'hunted' : null);
    const failure = yield* isTaking ? this.take(way, isNews) : this.setDown(way, load, isNews);
    if (failure === null && option.do === 'take') this.fetching.note(player.time - start);
    if (failure === null && option.do === 'set down') this.delivering.note(player.time - start);
    return failure;
  }

  /** Seconds that everything may cost that goes wrong on a way. */
  private get mostTrouble(): number {
    const { isHunting, isStill } = this.hunter;
    if (isHunting) return HUNTED;
    // It may get better when it waits, unless nobody moves. But nobody waits for ever.
    return (isStill ? this.timeLeft / 2 : DAMAGE) * (1 + this.noWay);
  }

  private options(load: readonly PieceState[]): Option[] {
    const { player } = this;
    const stack = load.map(({ kind }) => kind);
    return optionsIn({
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

  private *take(way: Way<Errand>, isNews: () => 'hunted' | null): Keys<Failure | null> {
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
    if (arrival === 'gone' && way.goal.option.do === 'tidy') this.misses.note('pieces', id);
    if (typeof arrival === 'string') return arrival;
    const failure = arrival ? yield* this.work(press) : null;
    if (failure) return failure;
    if (inHand(player).has(id)) return null;
    this.misses.note('pieces', id);
    return 'missed';
  }

  private *setDown(
    way: Way<Errand>,
    load: readonly PieceState[],
    isNews: () => 'hunted' | null,
  ): Keys<Failure | null> {
    const { player } = this;
    const { option, press } = way.goal;
    const isLate = () => (this.timeLeft < SETTING_DOWN ? 'late' : isNews());
    const job = this.bring(way, () => way.goal.spot);
    const arrival = yield* this.guard.unless(job, isLate);
    if (typeof arrival === 'string') return arrival;
    if (this.load().length < load.length) return 'gone';
    if (!arrival) {
      if (option.do === 'set down') this.misses.note('places', option.job.place);
      yield* backOff(player, AWAY);
      return 'missed';
    }
    const failure = yield* this.work(press);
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

  /** Nothing can be done now. It waits, but away from its trees and from the other robot. */
  private *wait(): Keys {
    const { player, escape } = this;
    if (player.own.toolPoint[2] < AT_TREES) yield* backOff(player, AWAY);
    yield* player.wait(Math.min(LONGEST_WAIT, LOOK_AGAIN * (1 + this.noWay)));
    if (escape.isInTheWay) yield* escape.stepAside();
  }

  private isStillThere({ id, position }: PieceState): boolean {
    const now = this.player.state.pieces[id]!;
    const canTake = canBeTaken(now) || isFallen(now);
    return canTake && beside(now, position[0], position[2]) < MOVED;
  }
}
