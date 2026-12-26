/** Everything that goes on sounding at one robot: its motors in their frame, and its wheels. */
import type { RobotDefinition } from '../../robots/types';
import { clamp } from '../../shared/math';
import type { RobotNoise } from '../ears/robot-ears';
import { DRIVE_TRAIN, leverTrain, ROLLER_TRAIN, SERVO_TRAIN } from '../gears';
import type { Kit } from '../kit';
import { bumperDb, rollDb, slipDb } from '../levels';
import { fromDb } from '../make/dsp';
import type { Desk } from './desk';
import { GearVoice } from './gear-voice';
import { HumVoice } from './hum-voice';
import { gainNode, Knob } from './param';

export type VoiceKit = Required<Pick<Kit, 'hiss' | 'wander' | 'bodies'>>;

/** No two motors are quite alike, and their wheels are not either. */
const RIGHT_IS_FASTER = 1.0045;
/** An arm that goes up lifts its own weight. Downwards its motor only slows it. */
const UP = 0.85;
const DOWN = 0.25;
/** The air takes the high tones of whatever is far away. */
const FAR_PITCH = 2600;
const NEAR_PITCH = 14000;
/** What the noise has left after each filter, so that the levels mean what they say. */
const WHEELS = {
  roll: { type: 'lowpass', frequency: 430, Q: 0.5, whole: 9 },
  bumper: { type: 'bandpass', frequency: 760, Q: 0.6, whole: 6 },
  slip: { type: 'bandpass', frequency: 1500, Q: 1.6, whole: 6 },
} as const;

interface Place {
  /** Its number. No two robots have quite the same frame. */
  readonly seat: number;
  readonly isFar: boolean;
  readonly db: number;
}

export class RobotVoice {
  private readonly motors: readonly GearVoice[];
  private readonly lever: GearVoice | null;
  private readonly rollers: GearVoice | null;
  private readonly servo: GearVoice;
  private readonly hum: HumVoice;
  private readonly left: GearVoice;
  private readonly right: GearVoice;
  private readonly roll: Knob;
  private readonly bumper: Knob;
  private readonly slip: Knob;
  private readonly side: Knob;
  private readonly out: GainNode;
  private readonly hiss: AudioBufferSourceNode;

  constructor(
    { ctx, robots }: Desk,
    robot: RobotDefinition,
    kit: VoiceKit,
    { seat, isFar, db }: Place,
  ) {
    const side = new StereoPannerNode(ctx);
    this.out = gainNode(ctx, fromDb(db));
    const air = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: isFar ? FAR_PITCH : NEAR_PITCH,
      Q: 0.5,
    });
    this.out.connect(air).connect(side);
    side.connect(robots);
    this.side = new Knob(side.pan, 0.08);

    const frame = new ConvolverNode(ctx, {
      buffer: kit.bodies[seat % kit.bodies.length]!,
      disableNormalization: true,
    });
    frame.connect(this.out);
    const lever = robot.joints.find(
      ({ drive, max, min }) => drive.type === 'motor' && Number.isFinite(max - min),
    );
    const hasRollers = robot.joints.some(
      ({ drive, max }) => drive.type === 'motor' && !Number.isFinite(max),
    );
    let seed = 100 * seat;
    const motor = (train: typeof DRIVE_TRAIN): GearVoice =>
      new GearVoice(ctx, train, kit, frame, ++seed);
    this.left = motor(DRIVE_TRAIN);
    this.right = motor(DRIVE_TRAIN);
    this.servo = motor(SERVO_TRAIN);
    this.lever = lever ? motor(leverTrain(lever)) : null;
    this.rollers = hasRollers ? motor(ROLLER_TRAIN) : null;
    this.hum = new HumVoice(ctx, frame);
    this.motors = [this.left, this.right, this.servo, this.lever, this.rollers].filter(
      (voice) => voice !== null,
    );

    this.hiss = new AudioBufferSourceNode(ctx, { buffer: kit.hiss, loop: true });
    this.hiss.start();
    const wheels = ({ whole, ...filter }: (typeof WHEELS)[keyof typeof WHEELS]): Knob => {
      const level = gainNode(ctx, 0);
      this.hiss
        .connect(new BiquadFilterNode(ctx, filter))
        .connect(gainNode(ctx, whole))
        .connect(level)
        .connect(this.out);
      return new Knob(level.gain, 0.03);
    };
    this.roll = wheels(WHEELS.roll);
    this.bumper = wheels(WHEELS.bumper);
    this.slip = wheels(WHEELS.slip);
  }

  /** `load`: how hard the drive motors work. `pan`: from -1 at the left to 1. */
  set(noise: RobotNoise, load: number, pan: number, pitch: number, now: number): void {
    const { left, right, lever, rollers, servo, rolls, slips, onBumper } = noise;
    this.side.turn(clamp(pan, -1, 1), now);
    this.left.set(left, load, pitch, now);
    this.right.set(right * RIGHT_IS_FASTER, load, pitch, now);
    this.lever?.set(lever, lever > 0 ? UP : DOWN, pitch, now);
    this.rollers?.set(rollers, 0.6, pitch, now);
    this.servo.set(servo, 0.6, pitch, now);
    this.hum.set(noise.holds, pitch, now);
    this.roll.turn(heard(rollDb(rolls)), now);
    this.bumper.turn(heard(bumperDb(rolls, onBumper)), now);
    this.slip.turn(heard(slipDb(slips)), now);
  }

  stop(): void {
    for (const motor of this.motors) motor.stop();
    this.hum.stop();
    this.hiss.stop();
    this.out.disconnect();
  }
}

const FAINT_DB = -58;
const heard = (db: number): number => (db < FAINT_DB ? 0 : fromDb(db));
