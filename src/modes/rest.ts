/** Says when everything on the field has come to rest: pieces, robots and their arms. */
import { length, sub } from '../shared/math';
import type { RobotState, WorldState } from '../sim/types';

/** Slower than this lies still, in m/s. */
const STILL = 0.01;
/** A claw at the end of a long lift trembles a little, even when everything is switched off. */
const CLAW_STILL = 0.05;
/** A rocking cone stands still for an instant as well, so rest has to last. */
const REST_SECONDS = 0.1;

export class RestWatcher {
  private readonly needed: number;
  /** States in a row in which nothing moved. A match starts at rest. */
  private still = Infinity;

  constructor(
    private before: WorldState,
    private readonly rate: number,
  ) {
    this.needed = Math.round(REST_SECONDS * rate);
  }

  save(): number {
    return this.still;
  }

  /** `state` is that of the saved moment. */
  restore(still: number, state: WorldState): void {
    this.still = still;
    this.before = state;
  }

  /** Shows the state after every step. */
  update(state: WorldState): void {
    const rests =
      state.pieces.every((piece) => piece.speed < STILL) &&
      state.robots.every((robot, i) => this.isStill(robot, this.before.robots[i]!));
    this.still = rests ? this.still + 1 : 0;
    this.before = state;
  }

  get isReached(): boolean {
    return this.still >= this.needed;
  }

  /** The claw also shows when the arm moves or the robot turns on the spot. */
  private isStill(robot: RobotState, before: RobotState): boolean {
    const claw = length(sub(robot.toolPoint, before.toolPoint)) * this.rate;
    return length(robot.velocity) < STILL && claw < CLAW_STILL;
  }
}
