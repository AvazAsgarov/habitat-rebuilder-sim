/** Plays a whole match by a robot's own recipe, with the keys that a student has. */
import type { RobotDefinition } from '../../robots/types';
import type { Vec2 } from '../../shared/math';
import { CONTAINER, type Team } from '../../spec/field';
import { collect, deliver, keepLoad, pickUp, type Delivery } from './carrying';
import { pressAll, putDown } from './hand';
import { Journal } from './journal';
import { KeyDriver } from './key-driver';
import type { AutopilotOptions } from './options';
import { treePlaces, type TreePlace } from './places';
import type { Keys } from './player';
import { wayToPiece } from './route';
import { beside, inHand, isAboveNursery, isStack, looseOnOwnSide } from './sight';
import { firstPose, takeOne, tripsOf, type Trip } from './trips';

/** A trip only starts when as much time is left as the last trips took on average. */
const LAST_TRIPS = 3;
/** Seconds to set one loose block from the own side into a container at the end. */
const TIDY_SECONDS = 10;
const TIDY_BLOCK: Trip = {
  takes: [takeOne('block')],
  place: {
    over: 'container',
    press: ['place-1', 'grip', 'carry'],
    text: 'Set a loose block into a container',
  },
  closed: [false, true],
};
/** Nothing stands at a place when no piece is this close to it, in metres. */
const FREE = 0.09;

export class Autopilot extends KeyDriver {
  readonly journal = new Journal();
  private readonly trips: readonly Trip[];
  /** Pieces in the hand, in the order in which it took them. */
  private load: readonly number[] = [];
  /** How often it has missed each piece. */
  private readonly missed = new Map<number, number>();
  /** Seconds that each finished trip took, and the last part of it: from the full hand on. */
  private readonly took: number[] = [];
  private readonly delivered: number[] = [];

  constructor(robot: RobotDefinition, team: Team, options: Partial<AutopilotOptions> = {}) {
    super(robot, team, options);
    this.trips = tripsOf(robot);
  }

  protected override *play(): Keys {
    const { player } = this;
    yield* pressAll(player, ['carry']);
    const spoiled = new Set<number>();
    for (const place of player.options.places ?? treePlaces(player.team)) {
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
        const isTooLate = () => this.isTooLate;
        this.load = yield* collect(player, journal, trip, this.load, this.missed, isTooLate);
        if (this.load.length > 0 && this.isTooLate && isAboveNursery(player)) {
          yield* putDown(player);
          this.load = [];
        }
        if (this.load.length < trip.takes.length) continue;
        ways += 1;
        const taken = this.load;
        const hasTaken = player.time;
        result = yield* deliver(player, journal, trip, taken, this.spotFor(place, tree));
        if (result === 'lost') this.load = yield* keepLoad(player, taken);
        if (result === 'done') {
          this.delivered.push(player.time - hasTaken);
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

  private get secondsLeft(): number {
    return this.player.options.seconds - this.player.time;
  }

  private hasTime(): boolean {
    const last = this.took.slice(-LAST_TRIPS);
    const average = last.reduce((sum, took) => sum + took, 0) / LAST_TRIPS;
    return this.secondsLeft > average && !this.isTooLate;
  }

  /** No load gets into a container any more. What is still in the hand at the end costs points. */
  private get isTooLate(): boolean {
    return this.secondsLeft < Math.max(...this.delivered.slice(-LAST_TRIPS));
  }

  /** A loose piece on the own side costs points at the end. In a container a block earns some. */
  private *tidyUp(): Keys {
    const { player, journal } = this;
    if (inHand(player).size > 0 || this.secondsLeft < TIDY_SECONDS) return;
    if (!looseOnOwnSide(player).some(({ kind }) => kind === 'block')) return;
    const place = (player.options.places ?? treePlaces(player.team)).find(({ x, z }) =>
      player.state.pieces.every((piece) => beside(piece, x, z) > FREE),
    );
    const [take] = TIDY_BLOCK.takes;
    const wish = { kind: take!.kind, pose: firstPose(take!.press), holding: 0, missed: new Map() };
    const choice = place && wayToPiece(player, wish);
    if (!choice || choice.cost >= 0) return;
    yield* pickUp(player, take!, choice);
    if (!inHand(player).has(choice.piece.id)) return;
    yield* deliver(player, journal, TIDY_BLOCK, [choice.piece.id], [place.x, place.z]);
  }
}
