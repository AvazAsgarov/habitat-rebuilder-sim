import { describe, expect, it } from 'vitest';
import { mouthRadius } from '../robots/placing';
import { aimOf, findLanding, handPath, reachOf } from './reach';
import { ROBOTS } from '../robots/index';
import { jointPositions, landingPoint, partTransforms, toolPointIn } from '../robots/placing';
import type { PoseName } from '../robots/types';
import { add, fromHeading, IDENTITY, type Transform, type Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import { CONTAINER, CONTAINER_SPOTS } from '../spec/field';
import { BLOCK, CONE } from '../spec/pieces';

const STILL: Transform = { position: [0, 0, 0], rotation: IDENTITY };
const TURNED: Transform = { position: [0.4, 0, 0.9], rotation: fromHeading(2.1) };
const claws = ROBOTS.filter((robot) => mouthRadius(robot) === 0);

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe('landing of the hand', () => {
  it.each(ROBOTS.map((robot) => [robot.id, robot] as const))(
    '%s: the ring shows where the hand really comes down, from every height',
    (_, robot) => {
      const path = handPath(robot);
      const goal = apply(TURNED, landingPoint(robot));
      for (const [x, y, z] of [...path, toolPointIn(robot, 'carry')]) {
        // The joints never stand exactly where they should.
        const tool = apply(TURNED, [x + 0.0003, y + 0.0001, z]);
        const { spot } = findLanding(path, TURNED, tool, 0, () => 0);
        expect(flat(spot, goal)).toBeLessThan(0.0015);
      }
    },
  );

  it.each(ROBOTS.map((robot) => [robot.id, robot] as const))(
    '%s: the ring is right wherever the player drives the arm by hand',
    (_, robot) => {
      const { part, toolPoint } = robot.gripper;
      const main = robot.joints.find(({ id }) => id === robot.keys.hand[0]!.joints[0])!;
      const { joints } = robot.poses['pickup-block'];
      const goal = landingPoint(robot);
      for (let step = 0; step <= 20; step++) {
        const value = joints[main.id]! + ((main.max - joints[main.id]!) * step) / 20;
        const real = jointPositions(robot, { ...joints, [main.id]: value });
        const tool = apply(partTransforms(robot, real).get(part)!, toolPoint);
        const { spot } = findLanding(handPath(robot), STILL, tool, 0, () => 0);
        expect(flat(spot, goal), `${main.id} at ${value}`).toBeLessThan(0.0015);
      }
    },
  );

  it.each(claws.map((robot) => [robot.id, robot] as const))(
    '%s: a cone in the claw stops on the tree and not on the floor',
    (_, robot) => {
      const tree = CONTAINER.floor + 2 * BLOCK.height;
      const placed = toolPointIn(robot, 'place-cone');
      const tool = toolPointIn(robot, 'carry');
      const hang = placed[1] - tree;
      const { spot } = findLanding(handPath(robot), STILL, tool, hang, () => tree);
      expect(flat(spot, placed)).toBeLessThan(0.003);
      expect(spot[1]).toBeLessThan(placed[1] + 0.001);
    },
  );

  it('stays where it is when the hand is already down', () => {
    const [robot] = ROBOTS;
    const tool = add(toolPointIn(robot!, 'pickup-block'), [0, -0.002, 0]);
    expect(findLanding(handPath(robot!), STILL, tool, 0, () => 0).spot).toEqual(tool);
  });
});

describe('aim guide', () => {
  /** Puts the landing spot of a robot over the middle of a container. */
  const over = (id: string, pose: PoseName) => {
    const robot = ROBOTS.find((candidate) => candidate.id === id)!;
    const { position } = CONTAINER_SPOTS[0]!;
    const base = { position: add(position, [-landingPoint(robot)[0], 0, 0]), rotation: IDENTITY };
    return { reach: reachOf(robot), base, tool: apply(base, toolPointIn(robot, pose)), position };
  };

  it('draws the mouth of a tube on the ground, around a block', () => {
    const { reach, base, tool, position } = over('roller-tube', 'carry');
    const top = CONTAINER.floor + BLOCK.height;
    const block = [position[0], top - BLOCK.height / 2, position[2], ...IDENTITY];
    const { ring, to } = aimOf(reach, base, tool, ['block'], new Float32Array(block));
    expect(ring.radius).toBeGreaterThan(BLOCK.radius + 0.01);
    expect(ring.height).toBeCloseTo(CONTAINER.floor);
    expect(to[1]).toBeCloseTo(top);
  });

  it('draws the base of the cone that a claw holds, from its lower end', () => {
    const { reach, base, tool } = over('tree-lifter', 'carry');
    const cone = [tool[0], tool[1] - 0.04 + CONE.height / 2, tool[2], ...IDENTITY];
    const { ring, from } = aimOf(reach, base, tool, ['cone'], new Float32Array(cone));
    expect(ring.radius).toBe(CONE.radius);
    expect(from[1]).toBeCloseTo(tool[1] - 0.04);
  });
});
