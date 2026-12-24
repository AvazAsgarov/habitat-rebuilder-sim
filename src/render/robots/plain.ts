/** Fallback look: exactly what the physics sees. */
import type { BufferGeometry } from 'three';
import type { Part } from '../../robots/types';
import type { Team } from '../../spec/field';
import type { Material } from '../../spec/materials';
import { ALUMINIUM, BLACK_PART, CHARCOAL, PAD, TEAM_COLOR } from '../shade/palette';
import { Sculpt, type Finish } from '../shade/sculpt';
import { drawWheels } from './chassis';
import { draws, type RobotBuilder } from './types';

const FINISH: Partial<Record<Material, Finish>> = {
  aluminium: ALUMINIUM,
  plastic: CHARCOAL,
  pad: PAD,
};

/** `team` paints a plate on top. */
function plain(part: Part, team: Team | null): BufferGeometry {
  const s = new Sculpt();
  for (const { shape, at, rotation, material } of part.colliders) {
    s.finish(FINISH[material] ?? BLACK_PART).within(at, rotation ?? null, () => {
      if (shape.type === 'box') s.box(shape.size, [0, 0, 0], 0.0015);
      else s.cylinder(shape.radius, shape.length);
    });
  }
  const first = part.colliders[0];
  if (team && first?.shape.type === 'box') {
    const [x, y, z] = first.shape.size;
    s.finish({ color: TEAM_COLOR[team], roughness: 0.5 });
    s.box([x * 0.5, 0.002, z * 0.5], [first.at[0], first.at[1] + y / 2 + 0.001, first.at[2]]);
  }
  return s.build({ occlusion: true });
}

export const buildPlain: RobotBuilder = (robot, team) => ({
  parts: Object.fromEntries(
    robot.parts.map((part, index) => [
      part.id,
      draws(() => plain(part, index === 0 ? team : null), { painted: index === 0 }),
    ]),
  ),
  wheels: drawWheels(robot, team),
  gears: {},
  gearing: {},
  fittings: {},
  fitting: {},
});
