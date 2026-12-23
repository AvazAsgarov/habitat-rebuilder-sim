/** Fallback look: exactly what the physics sees. */
import type { BufferGeometry } from 'three';
import type { Material } from '../../spec/materials';
import { ALUMINIUM, BLACK_PART, CHARCOAL, PAD, TEAM_COLOR } from '../shade/palette';
import { Sculpt, type Finish } from '../shade/sculpt';
import { gripWheel } from './kit';
import type { RobotBuilder } from './types';

const FINISH: Partial<Record<Material, Finish>> = {
  aluminium: ALUMINIUM,
  plastic: CHARCOAL,
  pad: PAD,
};

export const buildPlain: RobotBuilder = (robot, team) => {
  const parts: Record<string, BufferGeometry> = {};
  const wheels: Record<string, BufferGeometry> = {};
  robot.parts.forEach((part, index) => {
    const s = new Sculpt();
    for (const { shape, at, rotation, material } of part.colliders) {
      s.finish(FINISH[material] ?? BLACK_PART).within(at, rotation ?? null, () => {
        if (shape.type === 'box') s.box(shape.size, [0, 0, 0], 0.0015);
        else s.cylinder(shape.radius, shape.length);
      });
    }
    const first = part.colliders[0];
    if (index === 0 && first?.shape.type === 'box') {
      const [x, y, z] = first.shape.size;
      s.finish({ color: TEAM_COLOR[team], roughness: 0.5 });
      s.box([x * 0.5, 0.002, z * 0.5], [first.at[0], first.at[1] + y / 2 + 0.001, first.at[2]]);
    }
    parts[part.id] = s.build({ occlusion: true });
  });
  for (const wheel of robot.wheels) {
    const s = new Sculpt();
    gripWheel(s, wheel.radius, wheel.width);
    wheels[wheel.id] = s.build({ occlusion: true });
  }
  return { parts, wheels };
};
