import { describe, expect, it } from 'vitest';
import {
  clearWalls,
  createRig,
  driverEye,
  EYE_HEIGHT,
  idlePose,
  MENU,
  NARROW_MENU,
  RAIL_CLEARANCE,
  USUAL_EDGES,
  type Point,
  type Subject,
} from './cameras';
import { IdleScene } from './idle';
import { LOOP_SECONDS } from './showcase';
import { project, robotCorners, touchesWall } from './testing';
import { ROBOTS } from '../robots/index';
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

const HALF = FIELD_SIZE / 2;
const RAIL = WALL_HEIGHT;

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

  it('shows the containers of the team while the robot works on its own side', () => {
    for (const subject of subjects()) {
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
  });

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
  it('never stand in a wall or below the mat', () => {
    for (const mode of ['chase', 'claw'] as const) {
      for (const subject of subjects()) {
        const { position } = createRig(mode).update(subject, 0);
        expect(touchesWall(position)).toBe(false);
        expect(position[1]).toBeGreaterThan(0.05);
      }
    }
  });

  it('keep the claw in the picture', () => {
    for (const mode of ['chase', 'claw'] as const) {
      for (const subject of subjects()) {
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
