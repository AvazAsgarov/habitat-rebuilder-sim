/** Only motors give a robot energy. What it pushes against, and its own joints, only take some. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { isPowered, type PoseName } from '../robots/types';
import { conjugate, dot, rotate, sub } from '../shared/math';
import { apply } from '../shared/transform';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE, type StartPose } from '../spec/field';
import { degrees } from '../spec/units';
import { readQuat, readVector, type SimBody } from './jolt/body';
import { GRAVITY } from './jolt/engine';
import { WHEEL_SAG } from './jolt/joints';
import { totalMass } from './jolt/robot';
import { run, touches } from './testing';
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
    return all.reduce((sum, body) => sum + energyOf(body), this.bars + this.tyres) - this.work;
  }

  /** What the bent bars of a lift hold, in J. */
  private get bars(): number {
    const { joints } = this.robot.definition;
    const angle = (id: string): number =>
      this.robot.joint(joints.find((joint) => joint.id === id)!).position;
    return joints.reduce((sum, { id, drive, follows }) => {
      if (drive.type !== 'link' || !follows) return sum;
      const bent = angle(id) - follows.ratio * angle(follows.joint);
      return sum + (drive.stiffness * bent * bent) / 2;
    }, 0);
  }

  /** What the pressed tyres hold, in J. */
  private get tyres(): number {
    const { definition, treads, wheels } = this.robot;
    const { transform } = this.robot;
    const up = rotate(transform.rotation, [0, 1, 0]);
    const share = totalMass(definition) / wheels.length;
    const stiffness = (share * GRAVITY) / WHEEL_SAG;
    return definition.wheels.reduce((sum, { at }, i) => {
      const mount = apply(transform, at);
      const both = [wheels[i]!, ...[treads.get(i)].filter((tread) => tread !== undefined)];
      return both.reduce((all, { position }) => {
        const pressed = dot(sub(position, mount), up);
        return all + (stiffness * pressed * pressed) / 2;
      }, sum);
    }, 0);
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

/**
 * J that a push may give back. On the bumper the tyres of Class Bot Plus roll a little on its edge.
 * With motors in the bars of a lift it was up to 6.8 J.
 */
const LITTLE = { wall: 0.03, bumper: 0.15, container: 0.002 } as const;
/** J that a crash may give a robot. */
const NOTHING = 0.003;

/** Metres from the middle of the robot to what it drives at. */
const AHEAD = 0.5;
const PLACES: Readonly<Record<keyof typeof LITTLE, StartPose>> = {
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

const cases = ROBOTS.flatMap((robot) =>
  (Object.keys(PLACES) as (keyof typeof PLACES)[]).flatMap((place) =>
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
        expect(most - begin, 'the crash gives nothing').toBeLessThan(NOTHING);
        expect(back, 'the push gives nothing').toBeLessThan(LITTLE[place]);
        world.dispose();
      }
    }
  },
);

/** The lowest point of what a robot holds out, in metres above the mat. */
const lowestOf = (world: PhysicsWorld): number => {
  const { bodies } = world['robots'][0]!.body;
  const hand = bodies.filter(({ ref }) => ref.endsWith('mechanism'));
  return Math.min(...hand.map(({ native }) => native.GetWorldSpaceBounds().mMin.GetY()));
};

/** m/s. In version 0.5 it was up to 0.5, and at full power a robot arrives with 1.1 to 1.5. */
const SLOWLY = 0.4;

/**
 * Tree Lifter once came back faster than it had come, but only where its claw caught the upper edge
 * of the bumper. So try every height, half a degree at a time, in turns straight and slanted.
 */
test.each(ROBOTS)(
  '$name comes back slowly from the bumper at every height of its hand',
  async (robot) => {
    const id = robot.keys.hand[0].joints[0]!;
    const lowest = robot.poses['pickup-block'].joints[id]!;
    for (let i = 0; ; i++) {
      const { x, z, heading } = PLACES.bumper;
      const pose = { x, z, heading: heading + degrees(i % 2 ? 7 : 0) };
      const world = await PhysicsWorld.create({
        pieces: [],
        robots: [{ team: 'blue', robotId: robot.id, pose }],
      });
      world['robots'][0]!['controller']['arms'].get(id)!.goTo(lowest + degrees(i / 2));
      run(world, 1.2, IDLE);
      if (lowestOf(world) > BUMPER.height) {
        world.dispose();
        expect(i, 'heights').toBeGreaterThan(10);
        return;
      }
      const book = new EnergyBook(world);
      let [least, gain, back, isOnWheels] = [book.balance, 0, 0, false];
      for (let step = 0; step < ARRIVES * world.rate; step++) {
        book.step(1);
        back = Math.max(back, world['robots'][0]!.body.frame.velocity[2]);
        // The edge of the bumper lifts a wheel at once, and that presses its tyre: another story.
        isOnWheels ||= touches(world, 'robot:blue:drivetrain', 'bumper');
        if (isOnWheels) continue;
        least = Math.min(least, book.balance);
        gain = Math.max(gain, book.balance - least);
      }
      expect(back, `m/s back at height ${i}`).toBeLessThan(SLOWLY);
      expect(gain, `J out of nothing at height ${i}`).toBeLessThan(0.1);
      world.dispose();
    }
  },
);
