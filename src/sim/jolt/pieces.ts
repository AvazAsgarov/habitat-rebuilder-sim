/** The foam blocks and cones. */
import type { Vec3 } from '../../shared/math';
import { FOAM_RESTITUTION } from '../../spec/materials';
import { BLOCK, CONE } from '../../spec/pieces';
import type { PieceStart } from '../types';
import type { SimBody } from './body';
import { LAYER, type Engine } from './engine';
import { cone, cylinder } from './shapes';

/** Foam this light cannot fall or fly faster through air. */
const MAX_SPEED = 8;

export function addPiece(engine: Engine, piece: PieceStart, id: number): SimBody {
  const isBlock = piece.kind === 'block';
  return engine.add({
    ref: `piece:${id}`,
    shape: isBlock ? cylinder(engine, BLOCK.radius, BLOCK.height) : cone(engine, CONE),
    layer: LAYER.piece,
    surface: 'foam',
    position: piece.position,
    rotation: piece.rotation,
    mass: isBlock ? BLOCK.mass : CONE.mass,
    restitution: FOAM_RESTITUTION,
    maxSpeed: MAX_SPEED,
  });
}

/** Points on the outside of a piece, around its middle; enough to see where it lies. */
export function pieceOutline(kind: PieceStart['kind']): Vec3[] {
  const { radius, height } = kind === 'block' ? BLOCK : CONE;
  const top = kind === 'block' ? BLOCK.radius : CONE.tipRadius;
  return Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).flatMap((angle): Vec3[] => [
    [Math.cos(angle) * radius, -height / 2, Math.sin(angle) * radius],
    [Math.cos(angle) * top, height / 2, Math.sin(angle) * top],
  ]);
}
