/** Plays a whole match by a robot's own recipe, with the keys that a student has. */
import type { RobotDefinition } from '../../robots/types';
import type { Vec2 } from '../../shared/math';
import type { RobotCommand, WorldState } from '../../sim/types';
import { CONTAINER, type Team } from '../../spec/field';
import type { PlayerInput } from '../types';
import { collect, deliver, keepLoad, pickUp, type Delivery } from './carrying';
import { pressAll } from './hand';
import { Journal } from './journal';
import { DEFAULTS, type AutopilotOptions } from './options';
import { treePlaces, type TreePlace } from './places';
import { Player, type Keys } from './player';
import { wayToPiece } from './route';
import { inHand, isStack, looseOnOwnSide } from './sight';
import { firstPose, takeOne, tripsOf, type Trip } from './trips';

const NOTHING: PlayerInput = { held: new Set(), pressed: new Set() };
/** A trip only starts when as much time is left as the last trips took on average. */
const LAST_TRIPS = 3;
/** Seconds to fetch one loose piece from the own side at the end. */
const TIDY_SECONDS = 6;

export class Autopilot {
  readonly journal = new Journal();
  private readonly player: Player;
  private readonly trips: readonly Trip[];
  private readonly run: Keys;
  /** Pieces in the hand, in the order in which it took them. */
  private load: readonly number[] = [];
  /** How often it has missed each piece. */
  private readonly missed = new Map<number, number>();
  /** Seconds that each finished trip took. */
  private readonly took: number[] = [];

  constructor(robot: RobotDefinition, team: Team, options: Partial<AutopilotOptions> = {}) {
    this.player = new Player(robot, team, { ...DEFAULTS, ...options });
    this.trips = tripsOf(robot);
    this.run = this.play();
  }

  /** The keys for the next step. Call it once for every physics step of the match. */
  next(state: WorldState): PlayerInput {
    this.player.see(state);
    const step = this.run.next();
    const keys = step.done ? NOTHING : step.value;
    this.player.send(keys);
    return keys;
  }

  /** What the keys of the last step tell the robot, for a match without a keyboard. */
  get command(): RobotCommand {
    return this.player.command;
  }

  /** True in a step in which the team should lift the stuck robot out. That costs points. */
  get wantsRescue(): boolean {
    return this.player.wantsRescue;
  }

  private *play(): Keys {
    const { player } = this;
    yield* pressAll(player, ['carry']);
    const spoiled = new Set<number>();
    for (const place of treePlaces(player.team)) {
      if (spoiled.has(place.container)) continue;
      const result = yield* this.build(place);
      if (result === 'no time') break;
      if (result !== 'stands') spoiled.add(place.container);
    }
    yield* this.tidyUp();
  }

  private *build(place: TreePlace): Keys<'stands' | 'fallen' | 'blocked' | 'no time'> {
    const { player, journal, trips } = this;
    const [start, keysBefore] = [player.time, player.keysPressed];
    const tree: number[] = [];
    let ways = 0;
    for (const trip of trips) {
      const tripStart = player.time;
      for (let result = null as Delivery | null; result !== 'done';) {
        // Every round takes at least one step, so that nothing can freeze the match.
        yield* player.hold();
        // With something in the way, a whole load goes to another container.
        if (result === 'blocked' && tree.length === 0) return 'blocked';
        if (this.load.length === 0 && !this.hasTime()) return 'no time';
        this.load = yield* collect(player, journal, trip, this.load, this.missed);
        if (this.load.length < trip.takes.length) continue;
        ways += 1;
        const taken = this.load;
        result = yield* deliver(player, journal, trip, taken, this.spotFor(place, tree));
        if (result === 'lost') this.load = yield* keepLoad(player, taken);
        if (result === 'done') {
          tree.push(...taken);
          this.load = [];
        }
      }
      this.took.push(player.time - tripStart);
      if (!isStack(player.state, tree, place, CONTAINER.floor)) {
        journal.note(player.time, 'fallen', trip.place.text);
        return 'fallen';
      }
    }
    journal.trees.push({
      time: player.time,
      seconds: player.time - start,
      trips: ways,
      keys: player.keysPressed - keysBefore,
    });
    return 'stands';
  }

  /** What stands there already shows the place better than any plan. */
  private spotFor({ x, z }: TreePlace, tree: readonly number[]): Vec2 {
    const top = tree.at(-1);
    if (top === undefined) return [x, z];
    const { position } = this.player.state.pieces[top]!;
    return [position[0], position[2]];
  }

  private hasTime(): boolean {
    const { time, options } = this.player;
    const last = this.took.slice(-LAST_TRIPS);
    return options.seconds - time > last.reduce((sum, took) => sum + took, 0) / LAST_TRIPS;
  }

  /** A loose piece on the own side costs points at the end, one in the hand does not. */
  private *tidyUp(): Keys {
    const { player } = this;
    if (inHand(player).size > 0 || player.options.seconds - player.time < TIDY_SECONDS) return;
    const [piece] = looseOnOwnSide(player);
    if (!piece) return;
    const take = takeOne(piece.kind);
    const wish = { kind: piece.kind, pose: firstPose(take.press), holding: 0, missed: new Map() };
    const choice = wayToPiece(player, wish);
    if (choice && choice.cost < 0) yield* pickUp(player, take, choice);
  }
}
