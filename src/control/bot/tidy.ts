/**
 * No hand can take a piece that has fallen over. But each one costs 50 points on the own side, so
 * the robot gets behind it and pushes it back into the nursery, where it costs nothing.
 */
import { sideAt } from '../../rules/zones';
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { BUMPER, PLAN, rectToWorld } from '../../spec/field';
import { pieceHeight, pieceRadius } from '../../spec/pieces';
import { degrees } from '../../spec/units';
import type { Player } from '../autopilot/player';
import { beside, canBeTaken, inHand, lyingAround } from '../autopilot/sight';
import { towards } from './ideas';
import type { Goal } from './ways';

const NURSERY = rectToWorld(PLAN.nursery);
/** Directions of the push, measured from straight across the border. */
const SLANTS = [0, -35, 35].map(degrees);
/** It thinks about so many pieces, the nearest ones. */
const CHOICE = 3;
/** A slanted push goes farther, and the piece slips off more easily. In seconds for each radian. */
const SLIPS = 3;
/** The robot starts this far behind the piece, and brings it so far over the border, in metres. */
const RUN_UP = 0.05;
const INSIDE = 0.07;
/** The push itself is not damage. In seconds, as much as a fallen cone counts. */
const MEANT = 9;

/** Pieces in the own lane that no hand can take any more. */
export function fallenInLane(player: Player): PieceState[] {
  const { state, team } = player;
  const held = inHand(player);
  return lyingAround(state).filter((piece) => {
    const [x, , z] = piece.position;
    if (canBeTaken(piece) || held.has(piece.id)) return false;
    return sideAt(x, z) === team && z > BUMPER.centerZ + BUMPER.width / 2;
  });
}

/** Ways to push one of these pieces home. */
export function goalsToSweep(player: Player, pieces: readonly PieceState[]): Goal[] {
  const { shape, team, stand } = player;
  const own = towards(team);
  const nearest = [...pieces]
    .sort((a, b) => beside(a, stand.x, stand.z) - beside(b, stand.x, stand.z))
    .slice(0, CHOICE);
  return nearest.flatMap((piece) => {
    const [x, , z] = piece.position;
    const reach = shape.body.front + pieceRadius(piece.kind);
    // It lies on its side, and may point at the robot.
    const back = shape.body.front + pieceHeight(piece.kind) / 2 + RUN_UP;
    const across = x * own - (NURSERY.maxX - INSIDE);
    return SLANTS.map((slant): Goal => {
      const [dx, dz] = [-own * Math.cos(slant), Math.sin(slant)];
      const way = across / Math.cos(slant);
      const spot: Vec2 = [x + way * dx, z + way * dz];
      const behind: Vec2 = [x - back * dx, z - back * dz];
      const push = { behind, id: piece.id, damage: MEANT };
      return { spot, reach, extra: SLIPS * Math.abs(slant), push };
    }).filter(({ spot }) => spot[1] > NURSERY.minZ && spot[1] < NURSERY.maxZ);
  });
}
