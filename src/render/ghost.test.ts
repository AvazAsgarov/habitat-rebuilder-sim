import { BufferGeometry, type Mesh } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { packTrack, type Track } from '../replay/track';
import { ROBOTS } from '../robots';
import { posePositions } from '../robots/placing';
import type { RobotDefinition } from '../robots/types';
import { STRIDE, transformAt } from '../sim/frame';
import { START_POSES } from '../spec/field';
import { Ghost } from './ghost';
import type { RobotShelf } from './robots/shelf';
import { placeRobot } from './stage';

const SECONDS = 4;
/** Metres per second. */
const SPEED = 0.5;

const startOf = (robot: RobotDefinition): Float32Array =>
  placeRobot(robot, START_POSES.blue, posePositions(robot, 'carry'));

/** The whole robot moved along x. */
function moved(pose: Float32Array, by: number): Float32Array {
  const values = pose.slice();
  for (let i = 0; i < values.length; i += STRIDE) values[i]! += by;
  return values;
}
function trackOf(robot: RobotDefinition): Track {
  const start = startOf(robot);
  return packTrack(robot.id, 'blue', { seconds: SECONDS, poseAt: (t) => moved(start, t * SPEED) });
}

const CHAIN = new BufferGeometry();
const shelf = {
  get(robotId: string) {
    const robot = ROBOTS.find(({ id }) => id === robotId)!;
    const shapes = (all: readonly { id: string }[]) =>
      Object.fromEntries(all.map(({ id }) => [id, new BufferGeometry()]));
    const parts = shapes(robot.parts);
    const on = robot.parts[0]!.id;
    const fitting = {
      whole: { breaks: 'left-front-chain', on, isBroken: false },
      torn: { breaks: 'left-front-chain', on, isBroken: true },
    };
    const fittings = { whole: CHAIN, torn: new BufferGeometry() };
    return { parts, wheels: shapes(robot.wheels), gears: {}, gearing: {}, fittings, fitting };
  },
} as unknown as RobotShelf;

const FAR = [9, 0, 9] as const;
let ghost: Ghost;
const strength = (): number => ghost['uniforms'].strength.value;
const meshes = (): Mesh[] => ghost['robot'].children as Mesh[];
/** Draws pictures for so many seconds while the drill shows this value. */
function show(value: number | null, seconds = 2): Float32Array {
  const pose = ghost.poseAt(value)!;
  for (let t = 0; t < seconds; t += 1 / 60) ghost.update(pose, FAR, FAR, 1 / 60);
  return pose;
}

beforeEach(() => {
  ghost = new Ghost();
});

describe.each(ROBOTS)('the ghost of $name', (robot) => {
  beforeEach(() => ghost.begin(trackOf(robot), 'blue', shelf));

  it('stands at the start until the clock runs, and then where the run was', () => {
    const start = startOf(robot);
    const close = (values: Float32Array, by: number): void =>
      moved(start, by).forEach((value, i) =>
        expect(Math.abs(values[i]! - value)).toBeLessThan(1e-3),
      );
    close(ghost.poseAt(null)!, 0);
    close(ghost.poseAt(1.23)!, 1.23 * SPEED);
    close(ghost.poseAt(SECONDS + 5)!, SECONDS * SPEED);
  });

  it('drives on the red side for a red player, and is the robot of blue seen in a mirror', () => {
    ghost.begin(trackOf(robot), 'red', shelf);
    const [red] = ghost.poseAt(null)!;
    expect(red).toBeCloseTo(START_POSES.red.x, 3);
    expect(ghost.poseAt(2)![0]).toBeCloseTo(red! - 2 * SPEED, 3);
  });

  it('has every part and every wheel in its place, twice: for the depth and for the glass', () => {
    const pose = show(2);
    const bodies = pose.length / STRIDE;
    // The last one is a chain on the frame. The robot of a best run is whole.
    expect(meshes()).toHaveLength(2 * bodies + 2);
    for (let i = 0; i < bodies; i++) {
      for (const { position, quaternion } of meshes().slice(2 * i, 2 * i + 2)) {
        const place = transformAt(pose, i);
        expect(position.toArray()).toEqual(place.position);
        expect(quaternion.toArray()).toEqual(place.rotation);
      }
    }
    for (const { geometry, position } of meshes().slice(-2)) {
      expect(geometry).toBe(CHAIN);
      expect(position.toArray()).toEqual([...pose.subarray(0, 3)]);
    }
  });
});

describe('the ghost', () => {
  const robot = ROBOTS[0]!;
  const track = trackOf(robot);

  it('is paler while it waits, and gone after its finish', () => {
    ghost.begin(track, 'blue', shelf);
    show(null);
    const waiting = strength();
    show(0.1);
    expect(waiting).toBeGreaterThan(0);
    expect(strength()).toBeGreaterThan(waiting);
    show(SECONDS);
    expect(ghost['robot'].visible).toBe(false);
  });

  it('leaves with the result, also when it is slower than the player', () => {
    ghost.begin(track, 'blue', shelf);
    show(1);
    ghost.leave();
    show(1);
    expect(ghost['robot'].visible).toBe(false);
  });

  it('waits at the start again after a restart', () => {
    ghost.begin(track, 'blue', shelf);
    show(3);
    ghost.begin(track, 'blue', shelf);
    expect(strength()).toBe(0);
    expect(ghost.poseAt(null)).toEqual(ghost.poseAt(0));
  });

  it('throws no shadow', () => {
    ghost.begin(track, 'blue', shelf);
    expect(meshes().some(({ castShadow }) => castShadow)).toBe(false);
  });

  it.each([
    ['no track', null],
    ['a broken one', { ...track, samples: track.samples.slice(9) }],
    ['one of a robot that is gone', { ...track, robotId: 'nobody' }],
  ])('is not there with %s', (_, broken) => {
    ghost.begin(track, 'blue', shelf);
    ghost.begin(broken, 'blue', shelf);
    expect(ghost.poseAt(1)).toBeNull();
    expect(meshes()).toHaveLength(0);
  });
});
