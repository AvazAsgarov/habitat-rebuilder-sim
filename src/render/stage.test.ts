import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { robotBuilder } from './robots/index';
import { SHADOW_PATTERN } from './shade/surface';
import { idleStage, placeRobot } from './stage';
import { heldPiece } from './support';
import { tapeStrips } from './world/ground';
import { rotate, type Vec3 } from '../shared/math';
import { ROBOTS } from '../robots/index';
import { posePositions } from '../robots/placing';
import { FIELD_SIZE } from '../spec/field';
import { BLOCK_COUNT, CONE_COUNT } from '../spec/pieces';

describe('scene behind the menu', () => {
  it('has all pieces of a match, none of them outside or inside another', () => {
    const { setup, frame } = idleStage();
    const count = (kind: string): number =>
      setup.pieces.filter((piece) => piece.kind === kind).length;
    expect([count('block'), count('cone')]).toEqual([BLOCK_COUNT, CONE_COUNT]);
    expect(frame.pieces.length).toBe(setup.pieces.length * 7);
    setup.pieces.forEach(({ position: [x, y, z] }, i) => {
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(FIELD_SIZE / 2);
      expect(y).toBeGreaterThan(0);
      setup.pieces.slice(i + 1).forEach(({ position: [ox, oy, oz] }) => {
        if (Math.abs(oy - y) < 0.02) expect(Math.hypot(ox - x, oz - z)).toBeGreaterThan(0.07);
      });
    });
  });

  it('shows a robot that holds a piece between its pads', () => {
    const { setup, frame } = idleStage();
    const robot = ROBOTS.find(({ id }) => id === setup.robots[0]!.robotId)!;
    const o = robot.parts.findIndex(({ id }) => id === robot.gripper.part) * 7;
    const values = frame.robots[0]!;
    const [x, y, z] = rotate(
      [values[o + 3]!, values[o + 4]!, values[o + 5]!, values[o + 6]!],
      robot.gripper.toolPoint,
    );
    const tool: Vec3 = [values[o]! + x, values[o + 1]! + y, values[o + 2]! + z];
    const kinds = setup.pieces.map(({ kind }) => kind);
    expect(heldPiece(tool, kinds, frame.pieces)).toBeGreaterThanOrEqual(0);
  });
});

describe('robots', () => {
  it.each(ROBOTS.map((robot) => [robot.id, robot] as const))(
    '%s has a shape for every part and wheel, close to what the physics uses',
    (id, robot) => {
      const look = robotBuilder(id)(robot, 'blue');
      const bodies = [
        ...robot.parts.map(({ id: part, colliders }) => ({
          shape: look.parts[part]?.(),
          colliders,
        })),
      ];
      for (const { shape, colliders } of bodies) {
        shape!.computeBoundingBox();
        const { min, max } = shape!.boundingBox!;
        for (const { at, shape: solid } of colliders) {
          if (solid.type !== 'box') continue;
          [min, max].forEach((corner, side) => {
            corner.toArray().forEach((value, axis) => {
              const edge = at[axis]! + ((side === 0 ? -1 : 1) * solid.size[axis]!) / 2;
              // The drawn part reaches at least as far as each collider, give or take 15 mm.
              if (side === 0) expect(value).toBeLessThan(edge + 0.015);
              else expect(value).toBeGreaterThan(edge - 0.015);
            });
          });
        }
        shape!.dispose();
      }
      for (const wheel of robot.wheels) {
        const shape = look.wheels[wheel.id]!();
        shape.computeBoundingBox();
        expect(shape.boundingBox!.max.x).toBeCloseTo(wheel.radius, 2);
        expect(shape.boundingBox!.max.z).toBeLessThan(wheel.width / 2 + 0.02);
      }
    },
  );

  it.each(ROBOTS.map((robot) => [robot.id, robot] as const))(
    '%s stands on its wheels in every ready position',
    (_, robot) => {
      for (const pose of Object.keys(robot.poses) as (keyof typeof robot.poses)[]) {
        const values = placeRobot(robot, { x: 1, z: 0.5, heading: 2 }, posePositions(robot, pose));
        expect(values.length).toBe((robot.parts.length + robot.wheels.length) * 7);
        robot.wheels.forEach((wheel, i) => {
          expect(values[(robot.parts.length + i) * 7 + 1]).toBeCloseTo(wheel.radius, 3);
        });
        expect(values.every(Number.isFinite)).toBe(true);
      }
    },
  );
});

describe('ground', () => {
  it('has tape only inside the walls, and no two strips that flicker over each other', () => {
    const strips = tapeStrips();
    expect(strips.length).toBeGreaterThan(5);
    strips.forEach(({ rect: a }, i) => {
      expect(Math.max(-a.minX, a.maxX, -a.minZ, a.maxZ)).toBeLessThanOrEqual(FIELD_SIZE / 2 + 1e-9);
      strips.slice(i + 1).forEach(({ rect: b }) => {
        const x = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
        const z = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
        expect(x > 1e-6 && z > 1e-6).toBe(false);
      });
    });
  });
});

describe('three.js', () => {
  it('still has the shadow filter that our softer one replaces', () => {
    expect(ShaderChunk.shadowmap_pars_fragment).toMatch(SHADOW_PATTERN);
  });
});
