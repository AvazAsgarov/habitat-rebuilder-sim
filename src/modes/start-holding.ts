/**
 * A robot that begins with pieces in its hand. They stand under the open hand, and before the clock
 * starts it closes and lifts them. So the claw really holds them, and nothing is glued.
 */
import { firstPose, takeOne } from '../control/autopilot/trips';
import { getRobot } from '../robots';
import { landingPoint } from '../robots/placing';
import { IDENTITY, type Vec2 } from '../shared/math';
import { IDLE, type PieceStart, type WorldSetup } from '../sim/types';
import type { StartPose, Team } from '../spec/field';
import { pieceHeight, type PieceKind } from '../spec/pieces';

/** Seconds for each step. In the last one everything comes to rest. */
const CLOSE = 0.6;
const UP = 2;
/**
 * Also with an empty hand the pieces have to touch what they stand on before the referee looks.
 * Otherwise a finished tree counts as won in the first second.
 */
const REST = 0.5;

/** Pieces on top of each other, from the bottom to the top. */
export function stacked(kinds: readonly PieceKind[], [x, z]: Vec2, floor = 0): PieceStart[] {
  let height = floor;
  return kinds.map((kind) => {
    const middle = height + pieceHeight(kind) / 2;
    height += pieceHeight(kind);
    return { kind, position: [x, middle, z], rotation: IDENTITY };
  });
}

/** `holds`: from the bottom to the top. Without any piece the hand is up and open. */
export function startHolding(
  holds: readonly PieceKind[],
  { team, robotId, pose }: { team: Team; robotId: string; pose: StartPose },
): WorldSetup {
  const [lowest] = holds;
  if (!lowest) {
    const before = [{ command: IDLE, seconds: REST }];
    return { pieces: [], robots: [{ team, robotId, pose, arm: 'carry', before }] };
  }
  const { x, z, heading } = pose;
  const [ahead] = landingPoint(getRobot(robotId));
  const underHand: Vec2 = [x + ahead * Math.cos(heading), z - ahead * Math.sin(heading)];
  const before = [
    { command: { ...IDLE, grip: true }, seconds: CLOSE },
    { command: { ...IDLE, grip: true, pose: 'carry' as const }, seconds: UP },
  ];
  return {
    pieces: stacked(holds, underHand),
    robots: [{ team, robotId, pose, arm: firstPose(takeOne(lowest).press), before }],
  };
}
