/** Everything that the hand could do next: where, with which keys, and what it is worth in seconds. */
import type { ReadyPose } from '../../robots/types';
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { MAX_LOOSE, RULES } from '../../spec/rules';
import { degrees } from '../../spec/units';
import type { Player } from '../autopilot/player';
import { firstPose, takeOne } from '../autopilot/trips';
import { grabOf, isFallen, isSkewed, type Grab } from './fallen';
import { freeSpots, isLoose, looseOnes, lossWith, piecesFor } from './pieces';
import { lossBy, priceOf, savedBy, type Option } from './plan';
import { setDownOn, takeWith } from './stacks';
import type { Goal } from './ways';

export interface Errand extends Goal {
  readonly option: Option;
  /** What the driver presses once the hand is above the spot. */
  readonly press: readonly (ReadyPose | 'grip')[];
}

/** How often it could not take a piece or reach a place in the containers, by their numbers. */
export class Misses {
  readonly pieces = new Map<number, number>();
  readonly places = new Map<number, number>();

  note({ option, pick }: Errand): void {
    if (option.do === 'put back') return;
    const [known, id] =
      option.do === 'set down' ? [this.places, option.job.place] : [this.pieces, pick!.piece.id];
    known.set(id, (known.get(id) ?? 0) + 1);
  }
}

/** Seconds that it would rather drive than try again what has not worked. */
const MISSED = 10;
/** A fallen cone rolls for a while. Nobody catches it while it is faster than this, in m/s. */
const ROLLS = 0.05;
/** After so many misses it wants another piece, as a person would. */
const GIVE_UP = 2;
/** Seconds of detour for each place that it would rather have than the next one. */
const ORDER_COUNTS = 1.5;
/** Seconds that the hand needs for each key. */
const FOR_EACH_KEY = 0.7;
/** A robot that sets something down looks at the containers, almost straight. */
const TO_CONTAINERS = { looks: { at: [Math.PI / 2], play: degrees(4) } };

export interface Occasion {
  readonly options: readonly Option[];
  /** What hangs in the hand, from the bottom up. */
  readonly load: readonly PieceState[];
  readonly misses: Misses;
  /** Chance that one more piece gets loose soon. */
  readonly nextComes: number;
  /** It has found no way for a while, so it thinks about pieces that are far away, too. */
  readonly isLost?: boolean;
}

export function errandsFor(
  player: Player,
  { options, load, misses, nextComes, isLost }: Occasion,
): Errand[] {
  const { robot, shape } = player;
  const price = priceOf(options);
  const loose = looseOnes(player);
  const stack = load.map(({ kind }) => kind);
  const saved = savedBy(loose.length, nextComes) / price;
  // To take one more, the hand lets go of its load for a moment. On the own side that counts, too.
  const isTooMany = loose.length <= MAX_LOOSE && loose.length + load.length > MAX_LOOSE;
  const lost = isTooMany ? -RULES['P-FIELD'].points / price : 0;

  const errand = (
    option: Option,
    press: Errand['press'],
    spot: Vec2,
    extra: number,
    more: Partial<Goal> = {},
  ): Errand => {
    const reach = shape.reach(firstPose(press));
    const work = FOR_EACH_KEY * press.length;
    return { option, press, spot, reach, work, extra: extra + lossBy(option, price), ...more };
  };
  /** The hand goes down on a piece on the mat. */
  const taking = (option: Option, press: Errand['press'], piece: PieceState, extra: number) => {
    const missed = MISSED * (misses.pieces.get(piece.id) ?? 0);
    const hand = shape.hand(firstPose(press));
    const { spot, looks } = isFallen(piece) ? grabOf(robot, piece) : standing(piece);
    return errand(option, press, spot, extra + missed + lossWith(player, piece), {
      ...(looks && { looks }),
      pick: { piece, hand },
    });
  };
  const canTry = ({ id, speed }: PieceState): boolean =>
    speed < ROLLS && (misses.pieces.get(id) ?? 0) < GIVE_UP;

  return withoutTwins(options, price).flatMap((option): Errand[] => {
    switch (option.do) {
      case 'take': {
        const { press } = takeWith(robot, stack, option.kind);
        return piecesFor(player, option.kind, isLost)
          .filter(canTry)
          .map((piece) => taking(option, press, piece, isLoose(player, piece) ? lost - saved : 0));
      }
      case 'tidy':
        return loose
          .filter(canTry)
          .map((piece) => taking(option, takeOne('block').press, piece, 0));
      case 'set down': {
        const { from, place, spot } = option.job;
        const missed = MISSED * (misses.places.get(place) ?? 0);
        return [
          errand(option, setDownOn(from), spot, ORDER_COUNTS * place + missed, TO_CONTAINERS),
        ];
      }
      case 'put back': {
        const lowest = load[0]!;
        const pose = isSkewed(lowest) ? 'pickup-block' : firstPose(takeOne(lowest.kind).press);
        const pick = { piece: lowest, hand: shape.hand(pose) };
        return freeSpots(player).map((spot) =>
          errand(option, [pose, 'grip', 'carry'], spot, 0, { pick }),
        );
      }
    }
  });
}

/** Any tree that needs such a piece will do, so only the best reason to take it stays. */
function withoutTwins(options: readonly Option[], price: number): Option[] {
  const kept: Option[] = [];
  for (const option of options) {
    const twin = kept.findIndex(
      (other) => option.do === 'take' && other.do === 'take' && other.kind === option.kind,
    );
    if (twin < 0) kept.push(option);
    else if (lossBy(option, price) < lossBy(kept[twin]!, price)) kept[twin] = option;
  }
  return kept;
}

const standing = ({ position: [x, , z] }: PieceState): Grab => ({ spot: [x, z] });
