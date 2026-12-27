/** Notices a robot that backs off while its hand is still down in a container, which holds it. */
import type { BodyRef, RobotState, WorldState } from '../../sim/types';
import { handTouches } from './touching';

/** Seconds of driving back without leaving the container. */
const PATIENCE = 2;
/** A robot that has moved so far, in metres, is not held. The wheels slip, so it does wobble. */
const HARDLY = 0.05;
/** The hand slides along the wall. After so many seconds without a touch it is out. */
const OUT = 1;

export interface ContainerMemory {
  readonly from: readonly [x: number, z: number] | null;
  readonly seconds: number;
  readonly apart: number;
  readonly needsHelp: boolean;
}

const NOTHING: ContainerMemory = { from: null, seconds: 0, apart: 0, needsHelp: false };

export class ContainerWatch {
  private memory = NOTHING;

  /** True from the moment the hint should appear until the hand is out of the container. */
  get needsHelp(): boolean {
    return this.memory.needsHelp;
  }

  save(): ContainerMemory {
    return this.memory;
  }

  restore(memory: ContainerMemory): void {
    this.memory = memory;
  }

  update(state: WorldState, robot: RobotState, backsOff: boolean, dt: number): void {
    const isTouching = robot.rescueIn === null && handTouches(state, robot, isContainer);
    const apart = isTouching ? 0 : this.memory.apart + dt;
    if (apart > OUT) {
      this.memory = NOTHING;
      return;
    }
    const [x, , z] = robot.position;
    const { from, seconds, needsHelp } = this.memory;
    const isHeld = from !== null && Math.hypot(x - from[0], z - from[1]) <= HARDLY;
    const held = backsOff && isHeld ? seconds + dt : 0;
    this.memory = {
      from: backsOff && isHeld ? from : [x, z],
      seconds: held,
      apart,
      needsHelp: needsHelp || held >= PATIENCE,
    };
  }
}

const isContainer = (ref: BodyRef): boolean => ref.startsWith('container:');
