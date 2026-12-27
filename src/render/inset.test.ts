import { describe, expect, it } from 'vitest';
import { tripsOf } from '../control/autopilot/trips';
import { getRobot, ROBOTS, type PoseName } from '../robots/index';
import type { Vec3 } from '../shared/math';
import { CONTAINER, CONTAINER_SPOTS, TEAMS, type ContainerSpot, type Team } from '../spec/field';
import { BLOCK, CONE, type PieceKind } from '../spec/pieces';
import { ContainerRig, createRig, USUAL_EDGES, type Subject } from './cameras';
import { seenPast, standAt } from './testing/hiding';
import { boxOf, FRAME, Inset } from './inset';
import { project } from './testing';

const DT = 1 / 60;

describe('the small picture of the hand', () => {
  /** The hand this far before its second container, seen from the side of the drivers. */
  const subjectAt = (team: Team, before: number): Subject => {
    const [x, , z] = CONTAINER_SPOTS.find(
      (spot) => spot.team === team && spot.index === 1,
    )!.position;
    return {
      team,
      robot: [x, 0, z + before + 0.35],
      heading: Math.PI / 2,
      tool: [x, 0.2, z + before],
      aspect: 16 / 9,
      covered: USUAL_EDGES,
    };
  };
  const wait = (inset: Inset, subject: Subject, isAllowed = true): number => {
    for (let i = 0; i < 30; i++) inset.update(subject, isAllowed, DT);
    return inset.opened;
  };

  it.each(TEAMS)('opens at a container of the own team and closes behind it: %s', (team) => {
    const inset = new Inset(() => false);
    expect(wait(inset, subjectAt(team, 0.35))).toBe(0);
    expect(wait(inset, subjectAt(team, 0.28))).toBe(1);
    // A hand that trembles at the border does not make it come and go.
    expect(wait(inset, subjectAt(team, 0.35))).toBe(1);
    expect(wait(inset, subjectAt(team, 0.45))).toBe(0);
  });

  it('does not open at a container of the other team', () => {
    const { tool, ...rest } = subjectAt('red', 0);
    expect(wait(new Inset(() => false), { ...rest, tool, team: 'blue' })).toBe(0);
  });

  it('is there only for somebody who drives and looks from the place of the driver', () => {
    const inset = new Inset(() => false);
    const subject = subjectAt('blue', 0);
    expect(wait(inset, subject, false)).toBe(0);
    expect(wait(inset, subject)).toBe(1);
    expect(wait(inset, subject, false)).toBe(0);
  });

  it('opens smoothly, or at once for somebody who asked for less motion', () => {
    const [smooth, calm] = [new Inset(() => false), new Inset(() => true)];
    const subject = subjectAt('blue', 0);
    for (const inset of [smooth, calm]) inset.update(subject, true, DT);
    expect(smooth.opened).toBeGreaterThan(0);
    expect(smooth.opened).toBeLessThan(0.1);
    expect(calm.opened).toBe(1);
  });

  const standsAt = new Map(
    ROBOTS.flatMap((robot) =>
      TEAMS.map((team) => {
        const spot = CONTAINER_SPOTS.find((one) => one.team === team)!;
        return [`${robot.id} ${team}`, standAt(robot, 'place-1', spot).subject] as const;
      }),
    ),
  );
  it.each([
    [1366, 768, USUAL_EDGES],
    [1920, 1080, USUAL_EDGES],
    [2560, 1080, USUAL_EDGES],
    [640, 360, USUAL_EDGES],
    [681, 768, { top: 0.15, bottom: 0.06, left: 0, right: 0 }],
    [510, 768, { top: 0.15, bottom: 0.06, left: 0, right: 0 }],
  ])('in %i x %i lies beside everything the display and the robot need', (width, height, edges) => {
    for (const team of TEAMS) {
      const box = boxOf(team, width, height, edges);
      expect(box.left).toBeGreaterThan(FRAME);
      expect(box.left + box.width).toBeLessThan(width - FRAME);
      expect(box.bottom).toBeGreaterThan(edges.bottom * height + FRAME);
      for (const robot of ROBOTS) {
        const { robot: at, heading, tool } = standsAt.get(`${robot.id} ${team}`)!;
        for (const spot of CONTAINER_SPOTS.filter((one) => one.team === team)) {
          const aside = spot.position[0] - tool[0];
          const place: Vec3 = [at[0] + aside, 0, at[2]];
          const pose = createRig('driver').update(
            {
              team,
              robot: place,
              heading,
              tool: [spot.position[0], tool[1], tool[2]],
              aspect: width / height,
              covered: edges,
            },
            0,
          );
          const wheels = robot.wheels.map(({ at: [x, , z], radius }) => {
            // It looks towards the containers, so its own x points away from the drivers.
            const seen = project(pose, width / height, [place[0] + z, 0, place[2] - x + radius]);
            return [((seen.x + 1) * width) / 2, ((seen.y + 1) * height) / 2] as const;
          });
          const lowest = Math.min(...wheels.map(([, y]) => y));
          const isAbove = lowest > box.bottom + box.height + FRAME;
          const isBeside =
            team === 'blue'
              ? Math.min(...wheels.map(([x]) => x)) > box.left + box.width + FRAME
              : Math.max(...wheels.map(([x]) => x)) < box.left - FRAME;
          expect(isAbove || isBeside, `${robot.id} at ${team} ${spot.index}`).toBe(true);
        }
      }
    }
  });
});

/** What each robot sets down in its recipe, from below, and how many blocks lie there before. */
const PLACINGS = ROBOTS.flatMap((robot) => {
  let below = 0;
  return tripsOf(robot).map(({ takes, place }) => {
    // Whoever goes down over the pieces takes the cone first, and still sets it down on top.
    const kinds: readonly PieceKind[] = takes.map(({ kind }) => kind).sort();
    const placing = [robot.id, place.press[0] as PoseName, kinds, below] as const;
    below += kinds.filter((kind) => kind === 'block').length;
    return placing;
  });
});

describe('at a container', () => {
  it('every placing of every recipe is looked at here', () => {
    const found = ROBOTS.flatMap(({ id, recipe }) =>
      recipe.filter(({ over }) => over === 'container').map(({ press }) => `${id} ${press[0]}`),
    );
    expect(PLACINGS.map(([id, pose]) => `${id} ${pose}`)).toEqual(found);
    // One after the other, or all of them at once: together it is always a whole tree.
    for (const { id } of ROBOTS) {
      const own = PLACINGS.filter(([robotId]) => robotId === id);
      expect(own.flatMap(([, , kinds]) => kinds)).toEqual(['block', 'block', 'cone']);
    }
  });

  /** Points all over the side of the pieces that looks at the eye. */
  function sidesOf(kinds: readonly PieceKind[], below: number, spot: ContainerSpot, eye: Vec3) {
    const [x, , z] = spot.position;
    const points: Vec3[] = [];
    let bottom = CONTAINER.floor + below * BLOCK.height + 0.002;
    for (const kind of kinds) {
      const { height, radius } = kind === 'block' ? BLOCK : CONE;
      const top = kind === 'block' ? radius : CONE.tipRadius;
      for (let i = 0; i < 24; i++) {
        const [cos, sin] = [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)];
        for (let k = 0; k < 6; k++) {
          const share = (k + 0.5) / 6;
          const r = radius + (top - radius) * share;
          const point: Vec3 = [x + cos * r, bottom + height * share, z + sin * r];
          const [dx, dy, dz] = eye.map((v, axis) => v - point[axis]!) as [number, number, number];
          if (dx * cos + dz * sin + (dy * (radius - top)) / height > 0) points.push(point);
        }
      }
      bottom += height;
    }
    return points;
  }

  /** The side of the container itself lies before what stands deep in it. */
  function isOverRim([x, y, z]: Vec3, spot: ContainerSpot, eye: Vec3): boolean {
    if (y >= CONTAINER.height) return true;
    const share = (CONTAINER.height - y) / (eye[1] - y);
    const dx = x + (eye[0] - x) * share - spot.position[0];
    const dz = z + (eye[2] - z) * share - spot.position[2];
    return Math.abs(dx) < CONTAINER.topLength / 2 && Math.abs(dz) < CONTAINER.topWidth / 2;
  }

  /** Points on the floor of a container and along its rim. */
  function insideOf({ position: [x, , z] }: ContainerSpot): Vec3[] {
    const { topLength, topWidth, bottomLength, bottomWidth, height, floor } = CONTAINER;
    const steps = Array.from({ length: 9 }, (_, i) => i / 8 - 0.5);
    return steps.flatMap((a) =>
      steps.flatMap((b): Vec3[] => [
        [x + a * bottomLength, floor, z + b * bottomWidth],
        ...(Math.abs(a) === 0.5 || Math.abs(b) === 0.5
          ? [[x + a * topLength, height, z + b * topWidth] as const]
          : []),
      ]),
    );
  }

  const spots = CONTAINER_SPOTS.filter(({ index }) => index === 1 || index === 3);
  describe.each(PLACINGS)('%s in its position %s', (id, pose, kinds, below) => {
    const stands = spots.map((spot) => ({ spot, ...standAt(getRobot(id), pose, spot) }));

    it.each([
      ['the small picture', () => new ContainerRig()],
      ['the camera behind', () => createRig('chase')],
    ])('%s shows at least half of piece and container', (_, rigOf) => {
      for (const { spot, subject, triangles } of stands) {
        const eye = rigOf().update(
          { ...subject, aspect: 16 / 9, covered: USUAL_EDGES },
          0,
        ).position;
        const sides = sidesOf(kinds, below, spot, eye);
        const open = sides.filter((point) => isOverRim(point, spot, eye));
        expect(seenPast(triangles, eye, open).length / sides.length).toBeGreaterThanOrEqual(0.5);
        const inside = insideOf(spot);
        expect(seenPast(triangles, eye, inside).length / inside.length).toBeGreaterThan(0.5);
      }
    });
  });
});
