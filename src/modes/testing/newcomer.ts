/**
 * Somebody who plays for the first time. It can drive, and that is all: where to go and what to press
 * it reads from the line above the keys. So whatever the line forgets to say does not happen. Like
 * everybody it also makes mistakes, each of them once.
 */
import { bringHand, follow, type Leg } from '../../control/autopilot/driving';
import { pressAll } from '../../control/autopilot/hand';
import { KeyDriver } from '../../control/autopilot/key-driver';
import type { Keys } from '../../control/autopilot/player';
import { wayToPiece, wayToSpot } from '../../control/autopilot/route';
import type { Action } from '../../control/types';
import { getRobot } from '../../robots';
import type { ReadyPose } from '../../robots/types';
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, isBeyondBumper, outwards } from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import type { SessionOptions } from '../types';
import type { DrillPilot } from './play-drill';

/** A line on the display, with what its keys do. */
export interface Said {
  readonly text: string;
  readonly keys: readonly Action[];
}

export type Mistake =
  /** Drives over the bumper before it has a piece. */
  | 'crosses empty'
  /** Brings the hand down beside the first piece. */
  | 'misses'
  /** Lets go on the way, behind the bumper. */
  | 'loses it';

/** So long it takes to read a line, in seconds. */
const READS = 0.2;
/** So long it looks at what a key has done. */
const LOOKS = 0.5;
/** Beside a piece, in metres: far enough that the hand closes on nothing. */
const BESIDE = 0.06;
/** Here it crosses the bumper, in metres from the middle of the field. No piece starts there. */
const LANE = 1.3;
/** So far in front of the bumper it stands straight, and so far behind it it stops. */
const RUN_UP = 0.75;

const flat = ({ position: [x, , z] }: PieceState): Vec2 => [x, z];
const isWithin = (distance: number, [ax, az]: Vec2, [bx, bz]: Vec2): boolean =>
  Math.hypot(ax - bx, az - bz) < distance;

export class Newcomer extends KeyDriver implements DrillPilot {
  /** What the display says now. */
  said: Said = { text: '', keys: [] };
  private readonly mistakes: Set<Mistake>;

  constructor(options: SessionOptions, mistakes: readonly Mistake[]) {
    super(getRobot(options.robotId), options.team, { seed: options.seed, pace: options.pace });
    this.mistakes = new Set(mistakes);
  }

  protected override *play(): Keys {
    for (;;) {
      yield* this.player.wait(READS);
      yield* this.obey(this.said);
    }
  }

  private *obey({ text, keys }: Said): Keys {
    if (text.startsWith('Drive straight over')) yield* this.driveOver();
    // Whatever it says about a piece over there, the way comes first.
    else if (/^(Go back|Now with)|(Take .* back)/.test(text) && !text.includes('loose')) {
      yield* this.driveBack();
    } else if (keys.length === 0) return;
    else if (/container|on top of/.test(text)) yield* this.setDown(text);
    else if (/^(Drive|Take|A loose|Set it on a block|Press down)/.test(text)) {
      yield* this.take(text);
    }
    // Everything else happens where the hand is.
    else yield* this.press();
  }

  private makes(mistake: Mistake): boolean {
    return this.mistakes.delete(mistake);
  }

  private get pose(): ReadyPose {
    return this.said.keys[0]!.replace('pose:', '') as ReadyPose;
  }

  /** The keys of the line, for as long as it stays the same. */
  private *press(): Keys {
    const { text, keys } = this.said;
    for (const key of keys) {
      yield* pressAll(this.player, [key.replace('pose:', '') as ReadyPose | 'grip']);
      yield* this.player.wait(LOOKS);
      if (this.said.text !== text) return;
    }
  }

  private *take(text: string): Keys {
    if (this.makes('crosses empty')) return yield* this.driveOver();
    const { player, pose } = this;
    const kind = text.includes('cone') && !text.includes('block') ? 'cone' : 'block';
    const holding = this.held.length;
    const way = wayToPiece(player, { kind, pose, holding, missed: new Map() });
    const piece = text.includes('loose')
      ? this.nearest(kind, (one) => this.isStray(one))
      : text.includes('together')
        ? this.nearest(kind, (one) => this.isUnderAnother(one))
        : way?.piece;
    if (!piece) return;
    if (way?.piece === piece && !(yield* follow(player, way.route.legs))) return;
    const [x, z] = flat(piece);
    const aside = this.makes('misses') ? BESIDE : 0;
    yield* bringHand(player, [x + aside, z], player.shape.reach(pose));
    yield* this.press();
  }

  private nearest(kind: PieceKind, fits: (piece: PieceState) => boolean): PieceState | undefined {
    const { state, own } = this.player;
    const far = ({ position: [x, , z] }: PieceState): number =>
      Math.hypot(x - own.toolPoint[0], z - own.toolPoint[2]);
    return state.pieces
      .filter((one) => one.kind === kind && fits(one))
      .sort((a, b) => far(a) - far(b))[0];
  }

  /** On the mat between the bumper and the containers. */
  private isStray({ position: [, y, z] }: PieceState): boolean {
    const containers = CONTAINER_SPOTS[0]!.position[2] + CONTAINER.topWidth / 2;
    return isBeyondBumper(z) && z > containers && y < CONTAINER.height;
  }

  private isUnderAnother(piece: PieceState): boolean {
    return this.player.state.pieces.some(
      (one) => one.position[1] > piece.position[1] && isWithin(0.04, flat(one), flat(piece)),
    );
  }

  /** What hangs in the raised hand. */
  private get held(): readonly PieceState[] {
    const [x, y, z] = this.player.own.toolPoint;
    return this.player.state.pieces.filter(
      (one) => y > 0.1 && one.position[1] > 0.1 && isWithin(0.05, flat(one), [x, z]),
    );
  }

  private *setDown(text: string): Keys {
    const { player, pose } = this;
    const blocks = text.includes('two blocks') ? 2 : text.includes('on the block') ? 1 : 0;
    const spot = this.containerWith(blocks);
    const route = wayToSpot(player, spot, pose);
    if (route && !(yield* follow(player, route.legs))) return;
    yield* bringHand(player, spot, player.shape.reach(pose));
    yield* this.press();
  }

  /** The middle of the stack with so many blocks, or of an empty container. The outer ones first. */
  private containerWith(blocks: number): Vec2 {
    const { state, team } = this.player;
    const spots = CONTAINER_SPOTS.filter((one) => one.team === team)
      .map(({ position: [x, , z] }): Vec2 => [x, z])
      .sort(([a], [b]) => Math.abs(b) - Math.abs(a));
    for (const spot of spots) {
      const inside = state.pieces.filter(
        (one) => one.position[1] < CONTAINER.height && isWithin(0.1, flat(one), spot),
      );
      if (inside.length === blocks) return inside[0] ? flat(inside[0]) : spot;
    }
    return spots[0]!;
  }

  private *driveOver(): Keys {
    const { player } = this;
    yield* this.cross(-1);
    const isThere = isBeyondBumper(player.own.toolPoint[2]);
    if (isThere && this.held.length > 0 && this.makes('loses it')) yield* player.press('grip');
    yield* player.wait(LOOKS);
  }

  /** In reverse, so that it sees the pieces again. */
  private *driveBack(): Keys {
    yield* this.cross(1);
    yield* this.player.wait(LOOKS);
  }

  /** Straight over the bumper, `way` 1 into the nursery and -1 to the containers. */
  private *cross(way: 1 | -1): Keys {
    const { player } = this;
    const x = outwards(player.team) * LANE;
    const [start, end] = [BUMPER.centerZ - way * RUN_UP, BUMPER.centerZ + way * RUN_UP];
    const backwards = way === 1;
    const legs: Leg[] = [{ to: [x, end], backwards }];
    if ((player.stand.z - start) * way < 0) legs.unshift({ to: [x, start], backwards });
    yield* follow(player, legs);
  }
}
