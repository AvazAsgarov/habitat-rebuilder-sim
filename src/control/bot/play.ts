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
import { optionsBy, type BuildingPlan } from './building-plan';
import { errandsFor, Misses, type Errand } from './errands';
import type { Mistakes } from './careless';
import type { Escape } from './escape';
import { isFallen, isSkewed } from './fallen';
import type { Guard } from './guard';
import type { Hunter } from './hunter';
import { openJobs } from './jobs';
import { looseOnes } from './pieces';
import type { Option } from './plan';
import { rivalOf } from './rival';
import { canTopOut } from './stacks';
import { pointAhead } from './steps';
import type { Outlook } from './survey';
import type { Trouble } from './trouble';
import { wayToGoal, type Way } from './ways';

/** How a move ended when it did not work. */
type Failure = Trouble | 'gone' | 'late' | 'no way' | 'missed' | News;
/** A reason to think again in the middle of a move. */
type News = 'hunted' | 'tempted';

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
/** Next to a wreck, worse than this is no way at all: to be lifted free costs less. */
const WORST = 40;
/** Of the time that is left it gives up so much, rather than all of it. */
const STAKES = 0.7;
/**
 * After so many times without a way it tries short moves, and then it asks for help. Next to a wreck
 * that comes sooner, because there waiting is of no use.
 */
const PATIENCE = { normal: { tries: 2, help: 7 }, wreck: { tries: 1, help: 2 } } as const;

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
    private readonly mistakes: Mistakes | null = null,
    private readonly plan?: BuildingPlan,
  ) {}

  *match(): Keys {
    const { player, guard } = this;
    // A bot that takes over in the middle of a match may already have something in its hand.
    if (player.own.gripClosed) yield* player.press('grip');
    yield* pressAll(player, ['carry']);
    if (rivalOf(player) && player.time < OPENING) yield* this.open();
    for (;;) {
      if (this.mistakes && (yield* this.mistakes.make())) guard.reset();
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
    const { tries, help } = this.hunter.isWreck ? PATIENCE.wreck : PATIENCE.normal;
    if (this.noWay >= help) return yield* escape.callForHelp();
    const isOut = this.noWay === tries && (yield* escape.manoeuvre());
    if (!isOut) yield* this.wait();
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
    const isNews = (): News | null => {
      if (this.mistakes?.isTempted) return 'tempted';
      return !outlook.chase && this.hunter.isHunting ? 'hunted' : null;
    };
    const failure = yield* isTaking ? this.take(way, isNews) : this.setDown(way, load, isNews);
    if (failure === null && option.do === 'take') this.fetching.note(player.time - start);
    if (failure === null && option.do === 'set down') this.delivering.note(player.time - start);
    return failure;
  }

  /** Seconds that everything may cost that goes wrong on a way. */
  private get mostTrouble(): number {
    const { isHunting, isWreck, isStill } = this.hunter;
    if (isHunting) return HUNTED;
    // Next to a wreck it can only get better with help. Without that it goes, or it stays for ever.
    if (isWreck && this.escape.mayCall()) return Math.min(WORST, this.timeLeft / 2);
    if (isWreck) return STAKES * this.timeLeft;
    // It may get better when it waits, unless nobody moves.
    return isStill ? this.timeLeft / 2 : DAMAGE * (1 + this.noWay);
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
    if (arrival === 'gone' && way.goal.option.do === 'tidy') this.misses.note('pieces', id);
    if (typeof arrival === 'string') return arrival;
    if (arrival) yield* pressAll(player, press);
    if (inHand(player).has(id)) return null;
    this.misses.note('pieces', id);
    return 'missed';
  }

  private *setDown(
    way: Way<Errand>,
    load: readonly PieceState[],
    isNews: () => News | null,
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
    yield* pressAll(player, press);
    this.misses.places.clear();
    return null;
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
