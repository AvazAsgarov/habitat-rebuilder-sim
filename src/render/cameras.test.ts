import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  clearWalls,
  createRig,
  driverEye,
  FreeRig,
  MenuHand,
  EYE_HEIGHT,
  idlePose,
  MENU,
  NARROW_MENU,
  RAIL_CLEARANCE,
  type CameraPose,
  type Point,
  type Subject,
} from './cameras';
import { IdleScene } from './idle';
import { LOOP_SECONDS } from './showcase';
import { robotCorners } from './testing';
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
function* subjects(aspect = 16 / 9): Generator<Subject> {
  for (const team of TEAMS) {
    // From wall to wall, so the Starting Plots in the corners belong to it.
    for (let x = -REACH; x <= REACH + 0.01; x += REACH / 4) {
      for (let z = -REACH; z <= REACH + 0.01; z += REACH / 4) {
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
  seen.x += pose.shift[0];
  seen.y += pose.shift[1];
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

  // Measured on the screen at 1366 x 768: the score covers the top, the key help the bottom.
  it.each([16 / 9, 16 / 10])('keeps the whole robot out of the key help (%f wide)', (aspect) => {
    for (const subject of subjects(aspect)) {
      const pose = createRig('driver').update(subject, Infinity);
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
      const pose = createRig('driver').update(subject, Infinity);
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
      const pose = createRig('driver').update(subject, Infinity);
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

describe('free camera', () => {
  const subject = subjects().next().value!;

  it('goes on exactly from the picture before it', () => {
    for (const mode of ['driver', 'chase', 'top', 'claw'] as const) {
      const before = createRig(mode).update(subject, Infinity);
      const after = new FreeRig(before).update(subject, Infinity);
      for (const i of [0, 1, 2]) expect(after.position[i]).toBeCloseTo(before.position[i]!, 6);
      expect(after.fov).toBeCloseTo(before.fov, 6);
    }
  });

  it('can stand anywhere without going through the mat or a wall', () => {
    for (const { robot, ...rest } of subjects()) {
      const rig = new FreeRig(null);
      rig.turn(robot[0] * 3, robot[2]);
      rig.zoom(robot[0] > 0 ? 3 : 0.1);
      const { position, target } = rig.update({ robot, ...rest }, Infinity);
      expect(touchesWall(position)).toBe(false);
      expect(position[1]).toBeGreaterThan(0.04);
      expect(target[0]).toBeCloseTo(robot[0], 9);
    }
  });
});

describe('the robot in the hand', () => {
  const menu = (): CameraPose => idlePose(0, 16 / 9, MENU);

  it('changes nothing until it is touched, and again after it was let go', () => {
    const hand = new MenuHand();
    const before = hand.update(menu(), Infinity);
    for (const i of [0, 1, 2]) expect(before.position[i]).toBeCloseTo(menu().position[i]!, 9);
    hand.turn(0.4, 0.2);
    hand.zoom(0.4, [0.7, 0.2], 16 / 9);
    expect(hand.isNear).toBe(true);
    hand.letGo();
    const after = hand.update(menu(), Infinity);
    for (const i of [0, 1, 2]) expect(after.position[i]).toBeCloseTo(menu().position[i]!, 9);
  });

  it('keeps the detail under the pointer while it comes nearer', () => {
    const hand = new MenuHand();
    const aspect = 16 / 9;
    const before = hand.update(menu(), Infinity);
    const detail: Point = [before.target[0] + 0.1, 0.12, before.target[2] + 0.02];
    const at = project(before, aspect, detail);
    for (let i = 0; i < 6; i++) {
      hand.zoom(0.88, [at.x, at.y], aspect);
      hand.update(menu(), Infinity);
    }
    const now = project(hand.update(menu(), Infinity), aspect, detail);
    expect(now.x).toBeCloseTo(at.x, 1);
    expect(now.y).toBeCloseTo(at.y, 1);
  });

  it('never looks from below the mat', () => {
    const hand = new MenuHand();
    hand.turn(0, -3);
    for (let i = 0; i < 20; i++) hand.zoom(0.8, [0.5, -0.9], 16 / 9);
    expect(hand.update(menu(), Infinity).position[1]).toBeGreaterThan(0.015);
  });
});
