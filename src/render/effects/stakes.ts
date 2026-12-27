/**
 * Finds room for the signs of what is at stake. Each stands over its place. Signs that say the same
 * and would stand on each other become one for all of them, such as "3 × −50". A sign that finds no
 * room near its place is left out, because farther away it would speak of something else.
 */
import type { Vec3 } from '../../shared/math';
import type { StakeMark } from '../marks';
import { placeSign, type Box, type Size } from './layout';
import type { Screen } from './screen';

/** One sign for one or several places with the same points. */
interface StakePlate extends Box {
  readonly points: number;
  readonly count: number;
}

/** What the last picture showed. Without it, signs would come and go while the robot drives. */
export interface StakeMemory {
  /** The points of which several signs were one. */
  readonly gathered: ReadonlySet<number>;
  readonly leftOut: readonly StakeMark[];
}

export const NO_STAKES: StakeMemory = { gathered: new Set(), leftOut: [] };

/** Metres that a sign stands over its place. */
const OVER = 0.03;
/** Signs come together when they touch, and part again when they are so many sizes apart. */
const PART = 1.35;
/** A sign may be moved so many of its heights. To come back it needs a little more room. */
const FAR = { leave: 1.7, back: 1.3 } as const;
/** The same place in two pictures in a row, in metres: a robot with a piece does not get farther. */
const SAME_PLACE = 0.1;

interface Wished {
  readonly mark: StakeMark;
  readonly x: number;
  /** Where the lower edge of the sign should be. */
  readonly foot: number;
}

/** `robot`: what is close to it goes first. `taken` gets every sign that has found a place. */
export function placeStakes(
  marks: readonly StakeMark[],
  screen: Screen,
  sizeOf: (points: number, count: number) => Size,
  robot: Vec3 | null,
  taken: Box[],
  before: StakeMemory,
): { readonly plates: readonly StakePlate[]; readonly memory: StakeMemory } {
  const wished = marks.flatMap((mark): Wished[] => {
    const { x, y, isSeen } = screen.find(mark.at);
    return isSeen ? [{ mark, x, foot: y - screen.pixels(OVER, mark.at) }] : [];
  });
  const wayTo = ({ mark: { at, inHand } }: Wished): number => {
    if (inHand) return -1;
    return robot ? Math.hypot(at[0] - robot[0], at[2] - robot[2]) : screen.distanceTo(at);
  };
  const near = wished.map((one) => ({ one, way: wayTo(one) })).sort((a, b) => a.way - b.way);
  const groups = gather(
    near.map(({ one }) => one),
    (points) => sizeOf(points, 1),
    before.gathered,
  );
  const plates: StakePlate[] = [];
  const leftOut: StakeMark[] = [];
  for (const group of groups) {
    const { mark } = group[0]!;
    const { points } = mark;
    const size = sizeOf(points, group.length);
    const x = group.reduce((sum, one) => sum + one.x, 0) / group.length;
    // Over the highest of them, so that it covers none.
    const y = Math.min(...group.map(({ foot }) => foot)) - size.halfHeight;
    const box = placeSign({ ...size, x, y, gap: -size.halfWidth }, 1, taken, screen.room);
    const wasLeftOut = before.leftOut.some((one) => isSamePlace(one, mark));
    const most = (wasLeftOut ? FAR.back : FAR.leave) * 2 * size.halfHeight;
    if (Math.hypot(box.x - x, box.y - y) > most) {
      leftOut.push(mark);
      continue;
    }
    plates.push({ ...box, points, count: group.length });
    taken.push(box);
  }
  const several = groups.filter((group) => group.length > 1);
  return {
    plates,
    memory: { gathered: new Set(several.map(([one]) => one!.mark.points)), leftOut },
  };
}

/** A piece in the hand keeps a sign of its own: it only comes past the others. */
function gather(
  wished: readonly Wished[],
  sizeOf: (points: number) => Size,
  gathered: ReadonlySet<number>,
): Wished[][] {
  const groups: Wished[][] = [];
  for (const one of wished) {
    const { points, inHand } = one.mark;
    const { halfWidth, halfHeight } = sizeOf(points);
    // Two signs touch when their middles are two half sizes apart.
    const room = 2 * (gathered.has(points) ? PART : 1);
    const isClose = (other: Wished): boolean =>
      other.mark.points === points &&
      !other.mark.inHand &&
      Math.abs(other.x - one.x) < room * halfWidth &&
      Math.abs(other.foot - one.foot) < room * halfHeight;
    const close = inHand ? [] : groups.filter((group) => group.some(isClose));
    const [first, ...others] = close;
    if (!first) {
      groups.push([one]);
      continue;
    }
    first.push(one, ...others.flat());
    for (const other of others) groups.splice(groups.indexOf(other), 1);
  }
  return groups;
}

const isSamePlace = (one: StakeMark, other: StakeMark): boolean =>
  one.points === other.points &&
  Math.hypot(...one.at.map((value, i) => value - other.at[i]!)) < SAME_PLACE;
