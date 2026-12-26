import type { HandControl, PoseName, RobotDefinition } from '../robots/types';
import { clamp, dot, rotate } from '../shared/math';
import type { RobotCommand, RobotState } from '../sim/types';
import { degrees } from '../spec/units';
import { AntiTip, type AntiTipMemory } from './anti-tip';
import { isOnBumper } from './bumper-hint';
import { PACINGS, Ramp, RAMP_SECONDS, steady, type Pacing } from './pace';
import { SpeedKeeper, type KeeperMemory, type Push } from './speed-keeper';
import { squareUp, Squaring, type SquareUp, type SquaringMemory } from './square-up';
import { steeringHelp } from './steering-help';
import { Swing, type SwingMemory } from './swing';
import { ThrownBack, type ThrownBackMemory } from './thrown-back';
import type { Action, AssistLevel, Driver, Pace, PlayerInput } from './types';

/** About 0.3 m/s: a short tap then moves the claw by about a centimetre. */
const SLOW_DRIVE = 0.2;
/** With ready positions the arm only needs small corrections. */
const SLOW_ARM = 0.35;
/** About 42 degrees per second. */
const SLOW_TURN = 0.15;
/** Slow mode starts in the same way at every pace. */
const slowStart = steady(RAMP_SECONDS);
/** Power against a turn that should be over, per rad/s. Stronger makes the robot swing back. */
const TURN_BRAKE = 0.15;
/** A turn slower than this ends by itself, in rad/s. */
const TURN_OVER = 0.2;

/** Power that only beats the friction of wheels that slide sideways in a turn (measured). */
const TURN_FRICTION = 0.054;
/** Upwards share of the robot's own up direction at 3 degrees of tilt. */
const LEVEL = Math.cos(degrees(3));

const READY_POSITIONS: Partial<Record<Action, PoseName>> = {
  'pose:pickup-block': 'pickup-block',
  'pose:pickup-cone': 'pickup-cone',
  'pose:carry': 'carry',
  'pose:place-1': 'place-1',
  'pose:place-2': 'place-2',
  'pose:place-cone': 'place-cone',
};

const direction = (held: ReadonlySet<Action>, plus: Action, minus: Action): number =>
  Number(held.has(plus)) - Number(held.has(minus));

/** The bumper needs a strong push. At a wall the same push would lift the front of the robot. */
const pushAt = (robot: RobotState): Push => {
  if (!isOnBumper(robot)) return { most: 0.3, patience: 0.7 };
  const climbs = rotate(robot.rotation, [0, 1, 0])[1] < LEVEL;
  return { most: 0.55, patience: climbs ? Infinity : 0.7 };
};
const TURNING: Push = { most: 1, patience: Infinity };
const NO_PUSH: Push = { most: 0, patience: 0 };

const speeds = (keys: HandControl | undefined, speed: number): Record<string, number> =>
  Object.fromEntries((keys?.joints ?? []).map((id) => [id, speed]));

/** What the driver knows from the steps before. Its pace is a setting and no memory. */
export interface DriverMemory {
  readonly forward: number;
  readonly turn: number;
  readonly armSpeed: number;
  readonly toolSpeed: number;
  readonly grip: boolean | null;
  readonly endsTurn: boolean;
  readonly driveKeeper: KeeperMemory;
  readonly turnKeeper: KeeperMemory;
  readonly swing: SwingMemory;
  readonly squaring: SquaringMemory;
  readonly antiTip: AntiTipMemory;
  readonly thrownBack: ThrownBackMemory;
}

/** Drives any robot from the keys that its definition gives to its joints. */
export class ArmDriver implements Driver {
  private pacing!: Pacing;
  private readonly driveKeeper: SpeedKeeper;
  private readonly turnKeeper: SpeedKeeper;
  private readonly swing = new Swing();
  private readonly squaring = new Squaring();
  private readonly antiTip = new AntiTip();
  private readonly thrownBack = new ThrownBack();
  private forward!: Ramp;
  private turn!: Ramp;
  private readonly armSpeed = new Ramp();
  private readonly toolSpeed = new Ramp();
  /** As the robot has it, until the key is pressed: it may start with a piece in its hand. */
  private grip: boolean | null = null;
  /** The turn key was let go, and the robot still turns. */
  private endsTurn = false;

  constructor(
    private readonly robot: RobotDefinition,
    private readonly level: AssistLevel,
    pace: Pace = 'full',
  ) {
    const topSpeed = robot.driveMotor.freeSpeed * robot.wheels[0]!.radius;
    const halfTrack = Math.abs(robot.wheels[0]!.at[2]);
    this.driveKeeper = new SpeedKeeper({
      topSpeed,
      friction: 0,
      gain: 10,
    });
    // Turning answers more strongly to power than driving, so it gets less of it.
    this.turnKeeper = new SpeedKeeper({
      topSpeed: topSpeed / halfTrack,
      friction: TURN_FRICTION,
      gain: 5,
    });
    this.setPace(pace);
  }

  setPace(pace: Pace): void {
    this.pacing = PACINGS[pace];
    this.stop();
  }

  save(): DriverMemory {
    return {
      forward: this.forward.save(),
      turn: this.turn.save(),
      armSpeed: this.armSpeed.save(),
      toolSpeed: this.toolSpeed.save(),
      grip: this.grip,
      endsTurn: this.endsTurn,
      driveKeeper: this.driveKeeper.save(),
      turnKeeper: this.turnKeeper.save(),
      swing: this.swing.save(),
      squaring: this.squaring.save(),
      antiTip: this.antiTip.save(),
      thrownBack: this.thrownBack.save(),
    };
  }

  restore(memory: DriverMemory): void {
    this.forward.restore(memory.forward);
    this.turn.restore(memory.turn);
    this.armSpeed.restore(memory.armSpeed);
    this.toolSpeed.restore(memory.toolSpeed);
    this.grip = memory.grip;
    this.endsTurn = memory.endsTurn;
    this.driveKeeper.restore(memory.driveKeeper);
    this.turnKeeper.restore(memory.turnKeeper);
    this.swing.restore(memory.swing);
    this.squaring.restore(memory.squaring);
    this.antiTip.restore(memory.antiTip);
    this.thrownBack.restore(memory.thrownBack);
  }

  /** From standing, as at the start of a match. */
  private stop(): void {
    const { drive, turn, driveStart, turnStart, driveStop, turnStop } = this.pacing;
    this.forward = new Ramp(drive, driveStart, driveStop);
    this.turn = new Ramp(turn, turnStart, turnStop);
    this.driveKeeper.forget();
    this.turnKeeper.forget();
    this.swing.forget();
    this.squaring.forget();
    this.endsTurn = false;
  }

  update({ held, pressed }: PlayerInput, robot: RobotState, dt: number): RobotCommand {
    this.grip ??= robot.gripClosed;
    if (pressed.has('grip')) this.grip = !this.grip;
    // In the hands of the team the wheels turn in the air. Afterwards the robot starts from nothing.
    const isLifted = robot.rescueIn !== null;
    if (isLifted) {
      this.antiTip.forget();
      this.thrownBack.forget();
    }
    // Safety comes before the keys.
    const order = isLifted ? 0 : this.antiTip.power(robot);
    if (order !== null) this.stop();
    const way = direction(held, 'forward', 'back');
    const drives = way !== 0;
    if (!drives) this.squaring.forget();
    const square = drives && this.pacing.squaresUp ? this.squaring.update(robot, dt) : null;
    const most = Math.min(this.antiTip.most(way, robot), this.thrownBack.most(way, robot));
    const forward = order ?? this.drive(held, robot, square, most, dt);
    return {
      forward,
      turn: order !== null ? 0 : this.steer(held, forward, robot, square, dt),
      pose: this.readyPosition(pressed),
      jog: this.jog(held, dt),
      grip: this.grip,
    };
  }

  private drive(
    held: ReadonlySet<Action>,
    robot: RobotState,
    square: SquareUp | null,
    allowed: number,
    dt: number,
  ): number {
    const slow = held.has('slow');
    const most = Math.min(slow ? SLOW_DRIVE : this.pacing.drive, allowed);
    // Driving would press its nose against the side wall, and then it cannot turn.
    const wanted = square?.waits ? 0 : direction(held, 'forward', 'back') * most;
    const power = this.forward.towards(wanted, dt, most, slow ? slowStart : undefined);
    const speed = dot(robot.velocity, rotate(robot.rotation, [1, 0, 0]));
    const push = allowed < 1 ? NO_PUSH : pushAt(robot);
    return this.driveKeeper.power(power, wanted !== 0, speed, push, dt);
  }

  private steer(
    held: ReadonlySet<Action>,
    forward: number,
    robot: RobotState,
    square: SquareUp | null,
    dt: number,
  ): number {
    const slow = held.has('slow');
    const { turn, brakesTurns, squaresUp } = this.pacing;
    const wanted = direction(held, 'left', 'right') * (slow ? SLOW_TURN : turn);
    if (wanted !== 0) {
      this.endsTurn = brakesTurns;
      if (squaresUp && squareUp(robot)?.waits) {
        const swing = this.swing.power(Math.sign(wanted), robot.yawRate, dt);
        if (swing !== null) return swing;
      } else {
        this.swing.forget();
      }
      const power = slow
        ? this.turn.towards(wanted, dt, PACINGS.full.turn, slowStart)
        : this.turn.towards(wanted, dt);
      // A side that should give more than its motor can slows down both, and that is no lag.
      const shared = Math.max(1, Math.abs(forward) + Math.abs(power));
      return this.turnKeeper.power(power, true, robot.yawRate * shared, TURNING, dt);
    }
    this.turnKeeper.power(0, false, robot.yawRate, TURNING, dt);
    this.swing.forget();
    const rest = this.turn.towards(this.help(held, robot), dt);
    this.endsTurn &&= Math.abs(robot.yawRate) > TURN_OVER;
    if (this.endsTurn) return clamp(-TURN_BRAKE * robot.yawRate, -turn, turn);
    const steers = held.has('left') || held.has('right');
    return (steers ? null : square?.turn) ?? rest;
  }

  private help(held: ReadonlySet<Action>, { rotation }: RobotState): number {
    const steers = held.has('left') || held.has('right');
    // Only while driving: a standing robot would turn away from the piece it was aimed at.
    const drives = direction(held, 'forward', 'back') !== 0;
    return this.level === 'easy' && drives && !steers ? steeringHelp(rotation) : 0;
  }

  private readyPosition(pressed: ReadonlySet<Action>): PoseName | null {
    if (this.level === 'hard') return null;
    let wanted: PoseName | null = null;
    for (const action of pressed) wanted = READY_POSITIONS[action] ?? wanted;
    return wanted;
  }

  private jog(held: ReadonlySet<Action>, dt: number): Record<string, number> {
    const byHand = this.level === 'hard';
    const pace = byHand && !held.has('slow') ? 1 : SLOW_ARM;
    const arm = this.armSpeed.towards(direction(held, 'arm-up', 'arm-down') * pace, dt);
    const toolTarget = byHand ? direction(held, 'tool-up', 'tool-down') * pace : 0;
    const tool = this.toolSpeed.towards(toolTarget, dt);
    const [armKeys, toolKeys] = this.robot.keys.hand;
    return {
      ...(arm !== 0 && speeds(armKeys, arm)),
      ...(tool !== 0 && speeds(toolKeys, tool)),
    };
  }
}
