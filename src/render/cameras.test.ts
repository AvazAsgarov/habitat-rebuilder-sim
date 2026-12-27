import { describe, expect, it } from 'vitest';
import {
  clearWalls,
  createRig,
  driverEye,
  EYE_HEIGHT,
  idlePose,
  RAIL_CLEARANCE,
  USUAL_EDGES,
  type Point,
  type Subject,
} from './cameras';
import { IdleScene } from './idle';
import { MENU, NARROW_MENU } from './menu-view';
import { LOOP_SECONDS } from './showcase';
import { isBetween, project, robotCorners, touchesWall } from './testing';
import { ROBOTS, type PoseName, type RobotDefinition } from '../robots/index';
import { partTransforms, posePositions, solidsOf } from '../robots/placing';
import { add, clamp, fromHeading, rotate, sub, type Vec3 } from '../shared/math';
import { compose } from '../shared/transform';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  MAT_THICKNESS,
  START_POSES,
  TEAMS,
  WALL_HEIGHT,
  WALL_THICKNESS,
} from '../spec/field';

const DT = 1 / 60;
const HALF = FIELD_SIZE / 2;
const RAIL = WALL_HEIGHT;

/** Half of a window of 1920 x 1080 or 1366 x 768, of 1024 x 768, and of a very wide one. */
const HALVES = [8 / 9, 2 / 3, 32 / 27];
/** What two players see of the match display in their halves. */
const HALF_EDGES = { top: 0.15, bottom: 0.06, left: 0, right: 0 };

/** Robots everywhere a robot can stand, turned every way, with the claw in front. */
const REACH = HALF - 0.25;
function* subjects(aspect = 16 / 9, covered = USUAL_EDGES): Generator<Subject> {
  for (const team of TEAMS) {
    // From wall to wall, so the Starting Plots in the corners belong to it.
    for (let x = -REACH; x <= REACH + 0.01; x += REACH / 4) {
      for (let z = -REACH; z <= REACH + 0.01; z += REACH / 4) {
        for (let turn = 0; turn < 8; turn++) {
          const heading = (turn * Math.PI) / 4;
          const tool: Point = [x + 0.3 * Math.cos(heading), 0.2, z - 0.3 * Math.sin(heading)];
          yield { team, robot: [x, 0, z], heading, tool, aspect, covered };
        }
      }
    }
  }
}

describe('driver camera', () => {
  it('stands at eye height outside the wall, behind the Starting Plot', () => {
    for (const team of TEAMS) {
      const [x, y, z] = driverEye(team);
      expect(x).toBe(START_POSES[team].x);
      expect(y).toBeCloseTo(EYE_HEIGHT - MAT_THICKNESS);
      expect(z).toBeGreaterThan(HALF + WALL_THICKNESS + 0.3);
    }
  });

  it.each([16 / 9, 16 / 10, 21 / 9])('always shows the robot and its claw (%f wide)', (aspect) => {
    for (const subject of subjects(aspect)) {
      const pose = createRig('driver').update(subject, 0);
      expect(pose.position).toEqual(driverEye(subject.team));
      for (const point of [subject.robot, subject.tool]) {
        const { x, y } = project(pose, aspect, point);
        expect(Math.abs(x)).toBeLessThan(0.97);
        expect(Math.abs(y)).toBeLessThan(0.97);
      }
    }
  });

  // Measured on the screen at 1366 x 768: the score covers the top, the key help the bottom.
  it.each([16 / 9, 16 / 10])('keeps the whole robot out of the key help (%f wide)', (aspect) => {
    for (const subject of subjects(aspect)) {
      const pose = createRig('driver').update(subject, 0);
      for (const [dx, dz] of [
        [-0.2, 0.2],
        [0.2, 0.2],
        [0, 0.23],
      ] as const) {
        const near: Point = [subject.robot[0] + dx, 0, subject.robot[2] + dz];
        expect(project(pose, aspect, near).y).toBeGreaterThan(-1 + 2 * 0.125);
      }
    }
  });

  // It follows slowly. A player at full speed once saw the robot sink behind the keys for a second.
  it.each([
    [16 / 9, USUAL_EDGES],
    [8 / 9, HALF_EDGES],
  ] as const)(
    'does not lose a robot that races towards the driver (%f wide)',
    (aspect, covered) => {
      for (const team of TEAMS) {
        for (const x of [-1.5, -0.9, -0.3].map((place) => (team === 'blue' ? place : -place))) {
          const rig = createRig('driver');
          let [z, speed] = [-1.2, 0];
          for (let time = 0; time < 5; time += DT) {
            const willStop = z + speed ** 2 / (2 * 3) >= 1.55;
            if (time > 1) speed = clamp(speed + (willStop ? -3 : 3) * DT, 0, 1.66);
            z += speed * DT;
            const robot: Point = [x, 0, z];
            const subject = {
              team,
              robot,
              heading: -Math.PI / 2,
              tool: [x, 0.2, z + 0.3],
            } as const;
            const pose = rig.update({ ...subject, aspect, covered }, DT);
            const { y } = project(pose, aspect, [x, 0.08, z]);
            expect(y, `${team} at ${x}, ${z.toFixed(2)}`).toBeGreaterThan(2 * covered.bottom - 1);
          }
          expect(z).toBeGreaterThan(1.4);
        }
      }
    },
  );

  it.each(HALVES)('shows the whole robot to each of two players (%f wide)', (aspect) => {
    for (const subject of subjects(aspect, HALF_EDGES)) {
      const pose = createRig('driver').update(subject, 0);
      const [x, , z] = subject.robot;
      const points = [subject.tool, ...[-0.2, 0.2].map((dx): Point => [x + dx, 0, z + 0.2])];
      for (const point of points) {
        const seen = project(pose, aspect, point);
        expect(Math.abs(seen.x)).toBeLessThan(1);
        expect(seen.y).toBeGreaterThan(2 * HALF_EDGES.bottom - 1);
        expect(seen.y).toBeLessThan(1 - 2 * HALF_EDGES.top);
      }
    }
  });

  it.each([16 / 9, ...HALVES])(
    'shows the containers of the team while the robot works on its own side (%f wide)',
    (aspect) => {
      for (const subject of subjects(aspect, aspect > 1.5 ? USUAL_EDGES : HALF_EDGES)) {
        const side = subject.team === 'blue' ? -1 : 1;
        if (subject.robot[0] * side < 0) continue;
        const pose = createRig('driver').update(subject, 0);
        for (const { team, position } of CONTAINER_SPOTS) {
          if (team !== subject.team) continue;
          const rim: Point = [position[0], CONTAINER.height, position[2]];
          const { x, y } = project(pose, subject.aspect, rim);
          expect(Math.abs(x)).toBeLessThan(1);
          // Below the score.
          expect(y).toBeLessThan(1 - 2 * 0.125);
        }
      }
    },
  );

  it.each([16 / 9, 16 / 10])('hides no tree behind the score (%f wide)', (aspect) => {
    for (const subject of subjects(aspect)) {
      const pose = createRig('driver').update(subject, 0);
      for (const { position } of CONTAINER_SPOTS) {
        // The top of a finished tree.
        const top: Point = [position[0], 0.2, position[2]];
        const { x, y } = project(pose, aspect, top);
        // The score stands in the middle, a little more than half as wide as the picture.
        if (Math.abs(x) < 0.55) expect(y).toBeLessThan(1 - 2 * 0.118);
      }
    }
  });
});

describe('chase and claw camera', () => {
  /** A robot with its claw over a container, or a little before it, seen by a settled camera. */
  function* atContainers(robot: RobotDefinition, aspect: number) {
    const poses = (['carry', 'place-1', 'place-2'] as const).filter((pose) => robot.poses[pose]);
    for (const { team, position } of CONTAINER_SPOTS) {
      for (const pose of poses satisfies PoseName[]) {
        const parts = partTransforms(robot, posePositions(robot, pose));
        const hand = parts.get(robot.gripper.part)!;
        const own = compose(hand, { position: robot.gripper.toolPoint, rotation: [0, 0, 0, 1] });
        for (const before of [0, 0.1, 0.2]) {
          const heading = Math.PI / 2;
          const rotation = fromHeading(heading);
          const [x, y, z] = rotate(rotation, own.position);
          const place: Vec3 = [position[0] - x, 0, position[2] + before - z];
          const tool: Vec3 = [position[0], y, position[2] + before];
          const covered = aspect > 1.5 ? USUAL_EDGES : HALF_EDGES;
          const subject = { team, robot: place, heading, tool, aspect, covered };
          const places = new Map(
            [...parts].map(([id, part]) => [id, compose({ position: place, rotation }, part)]),
          );
          yield { subject, places, container: position };
        }
      }
    }
  }

  it.each(ROBOTS)('behind: the arm of $id hides little of the container', (robot) => {
    // What carries the claw. The claw itself has to be over the container.
    const moves = new Set([robot.gripper.part]);
    for (const { parent, child } of robot.joints) if (moves.has(parent)) moves.add(child);
    const arm = robot.parts.filter(({ id }) => !moves.has(id));
    let [hidden, all] = [0, 0];
    for (const { subject, places, container } of atContainers(robot, 16 / 9)) {
      const eye = createRig('chase').update(subject, 0).position;
      for (let i = 0; i <= 6; i++) {
        for (let k = 0; k <= 4; k++) {
          const spot: Point = [
            container[0] + (i / 6 - 0.5) * CONTAINER.bottomLength,
            CONTAINER.floor,
            container[2] + (k / 4 - 0.5) * CONTAINER.bottomWidth,
          ];
          all++;
          if (
            arm.some((part) =>
              solidsOf(part).some((solid) => isBetween(solid, places.get(part.id)!, eye, spot)),
            )
          ) {
            hidden++;
          }
        }
      }
    }
    expect(hidden / all).toBeLessThan(0.05);
  });

  it.each(HALVES)('behind: half a window has room for robot and container (%f wide)', (aspect) => {
    for (const robot of ROBOTS) {
      for (const { subject, container } of atContainers(robot, aspect)) {
        const pose = createRig('chase').update(subject, 0);
        const { x, y } = project(pose, aspect, [container[0], CONTAINER.height, container[2]]);
        expect(Math.abs(x)).toBeLessThan(0.75);
        expect(Math.abs(y)).toBeLessThan(0.7);
        const middle = project(pose, aspect, subject.robot);
        expect(Math.abs(middle.x)).toBeLessThan(0.9);
        expect(middle.y).toBeGreaterThan(-0.8);
      }
    }
  });

  it.each([
    ['usually', USUAL_EDGES],
    ['with a line above the keys', { top: 0.12, bottom: 0.22, left: 0, right: 0 }],
    ['in a small window with that line', { top: 0.19, bottom: 0.28, left: 0, right: 0 }],
    ['without keys', { top: 0.12, bottom: 0, left: 0, right: 0 }],
  ])('behind: the display lies beside the whole robot %s', (_, covered) => {
    for (const robot of ROBOTS) {
      const parts = partTransforms(robot, posePositions(robot, 'carry'));
      const own = robot.parts.map(({ id }) => parts.get(id)!);
      const hand = parts.get(robot.gripper.part)!;
      const reach = add(hand.position, rotate(hand.rotation, robot.gripper.toolPoint));
      for (let turn = 0; turn < 8; turn++) {
        const heading = (turn * Math.PI) / 4;
        // Far from the containers. Beside them it looks at the container and not at the robot.
        const place = { position: [0.9, 0, 0.7] as const, rotation: fromHeading(heading) };
        const tool = add(place.position, rotate(place.rotation, reach));
        const subject = { team: 'red', robot: place.position, heading, tool } as const;
        const pose = createRig('chase').update({ ...subject, aspect: 16 / 9, covered }, 0);
        const values = own.flatMap((part) => {
          const { position, rotation } = compose(place, part);
          return [...position, ...rotation];
        });
        const seen = robotCorners(robot, new Float32Array(values)).map(
          (corner) => project(pose, 16 / 9, corner).y,
        );
        expect(Math.min(...seen), robot.id).toBeGreaterThan(2 * covered.bottom - 1);
        expect(Math.max(...seen), robot.id).toBeLessThan(1 - 2 * covered.top);
      }
    }
  });

  it.each(['chase', 'claw'] as const)('%s: the picture moves softly when a line comes', (mode) => {
    const rig = createRig(mode);
    const [subject] = subjects();
    const before = rig.update(subject!, DT);
    const covered = { ...USUAL_EDGES, bottom: USUAL_EDGES.bottom + 0.1 };
    const first = rig.update({ ...subject!, covered }, DT);
    expect(first.shift[1] - before.shift[1]).toBeLessThan(0.01);
    let last = first;
    for (let i = 0; i < 180; i++) last = rig.update({ ...subject!, covered }, DT);
    expect(last.shift[1]).toBeCloseTo(0.1, 2);
  });

  it.each(['chase', 'claw'] as const)('%s: both teams see the same, mirrored', (mode) => {
    const [robot] = ROBOTS;
    const all = [...atContainers(robot!, 8 / 9)].map(({ subject }) => subject);
    for (const blue of all.filter(({ team }) => team === 'blue')) {
      const flip = ([x, y, z]: Vec3): Point => [-x, y, z];
      const red = { ...blue, team: 'red', robot: flip(blue.robot), tool: flip(blue.tool) } as const;
      const [a, b] = [blue, red].map((subject) => createRig(mode).update(subject, 0).position);
      expect(Math.hypot(...sub(flip(a!), b!))).toBeLessThan(1e-9);
    }
  });

  it('never stand in a wall or below the mat', () => {
    for (const mode of ['chase', 'claw'] as const) {
      for (const subject of subjects()) {
        const { position } = createRig(mode).update(subject, 0);
        expect(touchesWall(position)).toBe(false);
        expect(position[1]).toBeGreaterThan(0.05);
      }
    }
  });

  it.each([16 / 9, ...HALVES])('keep the claw in the picture (%f wide)', (aspect) => {
    for (const mode of ['chase', 'claw'] as const) {
      for (const subject of subjects(aspect)) {
        const pose = createRig(mode).update(subject, 0);
        const { x, y } = project(pose, subject.aspect, subject.tool);
        expect(Math.abs(x)).toBeLessThan(0.8);
        expect(Math.abs(y)).toBeLessThan(0.8);
      }
    }
  });

  it('follow without jerks, also when the robot turns on the spot', () => {
    for (const mode of ['chase', 'claw', 'driver'] as const) {
      const rig = createRig(mode);
      const dt = 1 / 60;
      let last: Point | null = null;
      let lastMove = 0;
      for (let i = 0; i < 600; i++) {
        // Drives a while, then turns quickly, then stops at once.
        const t = Math.min(i, 400) * dt;
        const heading = t < 2 ? 1.5 : 1.5 + (t - 2) * 2.5;
        const x = -1 + 0.4 * Math.min(t, 2);
        const tool: Point = [x + 0.3 * Math.cos(heading), 0.2, 0.6 - 0.3 * Math.sin(heading)];
        const place = { team: 'blue', robot: [x, 0, 0.6], heading, tool, aspect: 1.78 } as const;
        const subject = { ...place, covered: USUAL_EDGES };
        const { position } = rig.update(subject, dt);
        if (last) {
          const move = Math.hypot(
            position[0] - last[0],
            position[1] - last[1],
            position[2] - last[2],
          );
          expect(move).toBeLessThan(0.08);
          expect(Math.abs(move - lastMove)).toBeLessThan(0.012);
          lastMove = move;
        }
        last = [...position];
      }
      expect(lastMove).toBeLessThan(1e-4);
    }
  });

  it('stay the same distance above the rail however far out they are', () => {
    for (let out = 0; out < 1.5; out += 0.05) {
      const [, y] = clearWalls([HALF + out, 0.1, 0]);
      expect(y).toBeGreaterThanOrEqual(RAIL + RAIL_CLEARANCE);
    }
    expect(clearWalls([0, 0.1, 0])).toEqual([0, 0.1, 0]);
  });
});

describe('top camera', () => {
  it.each([16 / 9, 4 / 3, 0.6])(
    'shows the whole field with the containers up (%f wide)',
    (aspect) => {
      const [subject] = subjects(aspect);
      const pose = createRig('top').update(subject!, 0);
      for (const x of [-HALF, HALF]) {
        for (const z of [-HALF, HALF]) {
          const corner = project(pose, aspect, [x, 0, z]);
          expect(Math.max(Math.abs(corner.x), Math.abs(corner.y))).toBeLessThan(1);
          expect(Math.sign(corner.x)).toBe(Math.sign(x));
          expect(Math.sign(corner.y)).toBe(-Math.sign(z));
        }
      }
    },
  );

  it('keeps the field clear of the score at the top and the key help at the bottom', () => {
    const [subject] = subjects(16 / 9);
    const pose = createRig('top').update(subject!, 0);
    // The score takes 92 and the key help 85 of 720 lines.
    expect(project(pose, 16 / 9, [0, 0, -HALF]).y).toBeLessThan(1 - (2 * 92) / 720);
    expect(project(pose, 16 / 9, [0, 0, HALF]).y).toBeGreaterThan((2 * 85) / 720 - 1);
  });
});

describe('idle camera', () => {
  const screens = [
    ['on a laptop', 1280 / 720, MENU],
    ['on a large screen', 1920 / 1080, { left: 0.4, bottom: 0.11 }],
    ['on a tablet', 1024 / 768, { left: 0.5, bottom: 0.13 }],
    ['in a narrow window', 640 / 360, NARROW_MENU],
    ['without a panel', 0.6, { left: 0, bottom: 0.1 }],
  ] as const;

  // One full turn of the robot, with every movement of its mechanism.
  const moments = ROBOTS.flatMap((robot) => {
    const scene = new IdleScene(robot.id);
    return Array.from({ length: 80 }, (_, i) => {
      const seconds = (i / 80) * 4 * LOOP_SECONDS;
      return { seconds, points: robotCorners(robot, scene.frame(seconds).robots[0]!) };
    });
  });

  it.each(screens)('shows the whole robot beside the menu %s', (_, aspect, covered) => {
    for (const { seconds, points } of moments) {
      const pose = idlePose(seconds, aspect, covered);
      const seen = points.map((point) => project(pose, aspect, point));
      expect(Math.min(...seen.map(({ x }) => x))).toBeGreaterThan(2 * covered.left - 1);
      expect(Math.max(...seen.map(({ x }) => x))).toBeLessThan(1);
      expect(Math.min(...seen.map(({ y }) => y))).toBeGreaterThan(2 * covered.bottom - 1);
      expect(Math.max(...seen.map(({ y }) => y))).toBeLessThan(1);
    }
  });

  it.each(screens)(
    'never touches a wall and has no rail before its lens %s',
    (_, aspect, covered) => {
      for (let seconds = 0; seconds < 80; seconds += 2) {
        const pose = idlePose(seconds, aspect, covered);
        expect(touchesWall(pose.position)).toBe(false);
        if (pose.position[2] < HALF) continue;
        for (let along = -HALF; along <= HALF; along += 0.1) {
          const rail = project(pose, aspect, [along, RAIL, HALF]);
          expect(Math.abs(rail.x) < 1 && Math.abs(rail.y) < 1).toBe(false);
        }
      }
    },
  );
});
