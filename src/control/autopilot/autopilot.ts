/** Plays a whole match by a robot's own recipe, with the keys that a student has. */
import type { RobotDefinition } from '../../robots/types';
import type { Vec2 } from '../../shared/math';
import type { RobotCommand, WorldState } from '../../sim/types';
import { CONTAINER, type Team } from '../../spec/field';
import type { PlayerInput } from '../types';
import { collect, deliver, fetch } from './carrying';
import { pressAll } from './hand';
import { Journal } from './journal';
import { DEFAULTS, type AutopilotOptions } from './options';
import { treePlaces, type TreePlace } from './places';
import { Player, type Keys } from './player';
import { inHand, isStack, looseOnOwnSide } from './sight';
import { takeOne, tripsOf, type Trip } from './trips';

const NOTHING: PlayerInput = { held: new Set(), pressed: new Set() };
/** A trip only starts when a bit more time is left than the last trips took. */
const RESERVE = 1.1;
const LAST_TRIPS = 3;
/** Seconds to fetch one loose piece from the own side at the end. */
const TIDY_SECONDS = 6;

export class Autopilot {
  readonly journal = new Journal();
  private readonly player: Player;
  private readonly trips: readonly Trip[];
  private readonly run: Keys;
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

  private *play(): Keys {
    const { player } = this;
    yield* pressAll(player, ['carry']);
    const spoiled = new Set<number>();
    for (const place of treePlaces(player.team)) {
      if (spoiled.has(place.container)) continue;
      const result = yield* this.build(place);
      if (result === 'no time') break;
      if (result === 'fallen') spoiled.add(place.container);
    }
    yield* this.tidyUp();
  }

  private *build(place: TreePlace): Keys<'stands' | 'fallen' | 'no time'> {
    const { player, journal, trips } = this;
    const [start, keysBefore] = [player.time, player.keysPressed];
    const tree: number[] = [];
    let ways = 0;
    for (const trip of trips) {
      const tripStart = player.time;
      let load: readonly number[] | null = [];
      while (load) {
        load = yield* collect(player, journal, trip, load, () => this.hasTime());
        if (!load) return 'no time';
        if (load.length < trip.takes.length) continue;
        ways += 1;
        const taken = load;
        load = yield* deliver(player, journal, trip, load, this.spotFor(place, tree));
        if (!load) tree.push(...taken);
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
    const longest = Math.max(0, ...this.took.slice(-LAST_TRIPS));
    return options.seconds - time > RESERVE * longest;
  }

  /** A loose piece on the own side costs points at the end, one in the hand does not. */
  private *tidyUp(): Keys {
    const { player } = this;
    if (inHand(player).size > 0 || player.options.seconds - player.time < TIDY_SECONDS) return;
    const [piece] = looseOnOwnSide(player);
    if (piece) yield* fetch(player, takeOne(piece.kind));
  }
}
