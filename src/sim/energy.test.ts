/** Only motors give a robot energy. What it pushes against, and its own joints, only take some. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { isPowered, type PoseName } from '../robots/types';
import { conjugate, dot, rotate, sub } from '../shared/math';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE, type StartPose } from '../spec/field';
import { degrees } from '../spec/units';
import { readQuat, readVector, type SimBody } from './jolt/body';
import { GRAVITY } from './jolt/engine';
import { run } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

/** Energy of motion and of height, in J. */
function energyOf({ native, rotation, mass, centerOfMass }: SimBody): number {
  const motion = native.GetMotionProperties();
  const main = readQuat(motion.GetInertiaRotation());
  const inverse = readVector(motion.GetInverseInertiaDiagonal());
  const speed = readVector(native.GetLinearVelocity());
  const spin = rotate(
    conjugate(main),
    rotate(conjugate(rotation), readVector(native.GetAngularVelocity())),
  );
  const turning = spin.reduce((sum, w, i) => sum + (w * w) / inverse[i]!, 0);
  return (mass * dot(speed, speed) + turning) / 2 + mass * GRAVITY * centerOfMass[1];
}

/** Compares the energy that a robot has with the work that its motors do. */
class EnergyBook {
  private work = 0;
  private readonly robot;

  constructor(private readonly world: PhysicsWorld) {
    this.robot = world['robots'][0]!.body;
  }

  /** What the robot has, less what its motors gave it. It can only become less. */
  get balance(): number {
    const { bodies, treads } = this.robot;
    const all = [...bodies, ...treads.values()];
    return all.reduce((sum, body) => sum + energyOf(body), 0) - this.work;
  }

  /** One step with the drive motors at this power. */
  step(forward: number): void {
    const before = this.speeds();
    this.world.step({ blue: { ...IDLE, forward } });
    const after = this.speeds();
    this.pushes().forEach((push, i) => {
      this.work += (push * (before[i]! + after[i]!)) / 2;
    });
  }

  /** Speed of every joint and wheel, and in the same order what its motor pushed with. */
  private speeds(): number[] {
    const { robot } = this;
    const { joints } = robot.definition;
    const axle = rotate(robot.frame.rotation, [0, 0, 1]);
    const rolling = [...robot.wheels, ...robot.treads.values()];
    return [
      ...joints.filter(isPowered).map((joint) => robot.joint(joint).speed),
      ...rolling.map(({ spin }) => dot(sub(spin, robot.frame.spin), axle)),
    ];
  }

  private pushes(): number[] {
    const { robot } = this;
    const { joints } = robot.definition;
    const axles = [...robot['wheelJoints'], ...robot['treadJoints'].values()];
    return [
      ...joints.filter(isPowered).map(({ id }) => robot['joints'].get(id)!.effort()),
      ...axles.map((axle) => axle.effort()),
    ];
  }
}

/** Metres from the middle of the robot to what it drives at. */
const AHEAD = 0.5;
const PLACES: Readonly<Record<string, StartPose>> = {
  wall: { x: FIELD_SIZE / 2 - AHEAD, z: 1, heading: 0 },
  bumper: { x: 0, z: BUMPER.centerZ + BUMPER.width / 2 + AHEAD, heading: degrees(90) },
  container: {
    x: CONTAINER_SPOTS[1]!.position[0],
    z: CONTAINER_SPOTS[1]!.position[2] + CONTAINER.topWidth / 2 + AHEAD,
    heading: degrees(90),
  },
};
/** With the hand up a robot drives over the bumper. Only a low hand is stopped there. */
const HANDS: readonly PoseName[] = ['pickup-block', 'carry'];
/** Straight, and slanted, so that one corner or finger arrives first. */
const SKEWS = [0, 15];
const POWERS = [0.3, 1];
/** Seconds until a robot has arrived and its crash is over, and how long it pushes on. */
const ARRIVES = 2;
const HOLDS = 3;
/**
 * J. The springs of the wheels are not in the book, so a robot that rocks on the bumper gives back what
 * they took, up to 0.2 J. With motors in the bars of a lift it was up to 6.8 J.
 */
const LITTLE = 0.25;

const cases = ROBOTS.flatMap((robot) =>
  Object.keys(PLACES).flatMap((place) =>
    HANDS.filter((hand) => place !== 'bumper' || hand === 'pickup-block').map((hand) => ({
      name: robot.name,
      robot,
      place,
      hand,
    })),
  ),
);

test.each(cases)(
  '$name with its hand at $hand gets nothing back from the $place',
  async ({ robot, place, hand }) => {
    const start = PLACES[place]!;
    for (const skew of SKEWS) {
      for (const power of POWERS) {
        const pose = { ...start, heading: start.heading + degrees(skew) };
        const world = await PhysicsWorld.create({
          pieces: [],
          robots: [{ team: 'blue', robotId: robot.id, pose }],
        });
        run(world, 1.5, { ...IDLE, pose: hand });
        const book = new EnergyBook(world);
        const push = (seconds: number, look: () => void): void => {
          for (let i = 0; i < seconds * world.rate; i++) {
            book.step(power);
            look();
          }
        };
        const begin = book.balance;
        let most = begin;
        push(ARRIVES, () => (most = Math.max(most, book.balance)));
        let [least, back] = [book.balance, 0];
        push(HOLDS, () => {
          least = Math.min(least, book.balance);
          back = Math.max(back, book.balance - least);
        });
        expect(most - begin, 'the crash gives nothing').toBeLessThan(0.05);
        expect(back, 'the push gives nothing').toBeLessThan(LITTLE);
        world.dispose();
      }
    }
  },
);
