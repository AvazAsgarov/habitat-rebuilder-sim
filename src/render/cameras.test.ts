import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  clearWalls,
  createRig,
  driverEye,
  EYE_HEIGHT,
  idlePose,
  RAIL_CLEARANCE,
  type CameraPose,
  type Point,
  type Subject,
} from './cameras';
import { idleStage } from './stage';
import {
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
function* subjects(aspect = 16 / 9): Generator<Subject> {
  for (const team of TEAMS) {
    for (let x = -HALF + 0.25; x <= HALF - 0.25; x += 0.42) {
      for (let z = -HALF + 0.3; z <= HALF - 0.25; z += 0.42) {
        for (let turn = 0; turn < 8; turn++) {
          const heading = (turn * Math.PI) / 4;
          const tool: Point = [x + 0.3 * Math.cos(heading), 0.2, z - 0.3 * Math.sin(heading)];
          yield { team, robot: [x, 0, z], heading, tool, aspect };
        }
      }
    }
  }
}

/** Where a point appears in the picture: -1 to 1 in both directions. */
function project(pose: CameraPose, aspect: number, point: readonly number[]): Vector3 {
  const camera = new PerspectiveCamera((pose.fov * 180) / Math.PI, aspect, 0.05, 50);
  camera.position.set(...pose.position);
  camera.up.set(...pose.up);
  camera.lookAt(...pose.target);
  camera.updateMatrixWorld();
  const view = new Matrix4().copy(camera.matrixWorld).invert();
  const seen = new Vector3(point[0], point[1], point[2]).applyMatrix4(view);
  const front = seen.z < 0;
  seen.applyMatrix4(camera.projectionMatrix);
  seen.x += pose.shift;
  return front ? seen : new Vector3(9, 9, 9);
}

/** True when the camera is inside the clear sheets or the rails, or the wall hides it from there. */
function touchesWall([x, y, z]: Point): boolean {
  const out = Math.max(Math.abs(x), Math.abs(z));
  return y < RAIL + 0.03 && out > HALF - 0.05 && out < HALF + WALL_THICKNESS + 0.05;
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
      const pose = createRig('driver').update(subject, Infinity);
      expect(pose.position).toEqual(driverEye(subject.team));
      for (const point of [subject.robot, subject.tool]) {
        const { x, y } = project(pose, aspect, point);
        expect(Math.abs(x)).toBeLessThan(0.97);
        expect(Math.abs(y)).toBeLessThan(0.97);
      }
    }
  });

  it('shows the containers of the team while the robot works on its own side', () => {
    for (const subject of subjects()) {
      const side = subject.team === 'blue' ? -1 : 1;
      if (subject.robot[0] * side < 0) continue;
      const pose = createRig('driver').update(subject, Infinity);
      for (const { team, position } of CONTAINER_SPOTS) {
        if (team !== subject.team) continue;
        const { x, y } = project(pose, subject.aspect, position);
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(1);
      }
    }
  });
});

describe('chase and claw camera', () => {
  it('never stand in a wall or below the mat', () => {
    for (const mode of ['chase', 'claw'] as const) {
      for (const subject of subjects()) {
        const { position } = createRig(mode).update(subject, Infinity);
        expect(touchesWall(position)).toBe(false);
        expect(position[1]).toBeGreaterThan(0.05);
      }
    }
  });

  it('keep the claw in the picture', () => {
    for (const mode of ['chase', 'claw'] as const) {
      for (const subject of subjects()) {
        const pose = createRig(mode).update(subject, Infinity);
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
        const subject = { team: 'blue', robot: [x, 0, 0.6], heading, tool, aspect: 1.78 } as const;
        const { position } = rig.update(subject, i === 0 ? Infinity : dt);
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
      const pose = createRig('top').update(subject!, Infinity);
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
    const pose = createRig('top').update(subject!, Infinity);
    // The score takes 92 and the key help 85 of 720 lines.
    expect(project(pose, 16 / 9, [0, 0, -HALF]).y).toBeLessThan(1 - (2 * 92) / 720);
    expect(project(pose, 16 / 9, [0, 0, HALF]).y).toBeGreaterThan((2 * 85) / 720 - 1);
  });
});

describe('idle camera', () => {
  it('keeps the robot in the right two thirds, clear of the menu, and never touches a wall', () => {
    const { x, z } = idleStage().setup.robots[0]!.pose;
    for (const aspect of [16 / 9, 16 / 10]) {
      for (let seconds = 0; seconds < 200; seconds += 1) {
        const pose = idlePose(seconds, aspect);
        const seen = project(pose, aspect, [x, 0.1, z]);
        expect(seen.x).toBeGreaterThan(-0.1);
        expect(seen.x).toBeLessThan(0.85);
        expect(Math.abs(seen.y)).toBeLessThan(0.85);
        expect(touchesWall(pose.position)).toBe(false);
        // The rail in front of the camera stays out of the picture.
        for (let along = -HALF; along <= HALF; along += 0.1) {
          const rail = project(pose, aspect, [along, RAIL, HALF]);
          expect(Math.abs(rail.x) < 1 && Math.abs(rail.y) < 1).toBe(false);
        }
      }
    }
  });
});
