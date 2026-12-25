/** Hinges, sliders and wheel mounts with their motors. */
import type Jolt from 'jolt-physics/wasm';
import type { Vec3 } from '../../shared/math';
import type { Joint } from '../../robots/types';
import { FINGER_DAMPING, fingerStiffness } from '../robot/gripper';
import type { MotorOrder } from '../robot/motor';
import { readVector, type SimBody } from './body';
import type { Engine } from './engine';

export interface EngineJoint {
  readonly native: Jolt.Constraint;
  /** Radians or metres from where the joint was built. */
  position(): number;
  /** Speed motor: reaches `speed` with at most `limit` of torque or force. */
  drive(order: MotorOrder): void;
  /** Spring motor of a finger. */
  pull(position: number): void;
  /** What the motor did in the last step: torque or force times the length of the step. */
  effort(): number;
  /** Push that the parent gave its child in the last step, N.s, without the motor's turning. */
  carried(): Vec3;
}

/** A wheel sinks in this far under its share of the robot: soft tyre on a foam mat. */
const WHEEL_SAG = 0.001;
const WHEEL_DAMPING = 0.7;
const GRAVITY = 9.81;
/** Room for quick sideways loads on a finger, on top of its squeeze. */
const FINGER_RESERVE = 5;

const perpendicular = ([x, y]: Vec3): Vec3 =>
  Math.abs(y) > 0.9 || x === 0 ? [1, 0, 0] : [0, 1, 0];

const noSpring = (): never => {
  throw new Error('Only gripper sliders have a spring motor');
};
/** The engine tells it only for hinges. All our arms and lifts hang on the frame by hinges. */
const notMeasured = (): never => {
  throw new Error('Hits can be told apart only where a hinge joins the frame and the arm');
};

/** Full-turn hinges, such as a roller, have no stops. */
const hasStops = ({ min, max }: Joint): boolean => min >= -Math.PI && max <= Math.PI;

export function hingeJoint(engine: Engine, a: SimBody, b: SimBody, joint: Joint): EngineJoint {
  const { jolt, system } = engine;
  const settings = new jolt.HingeConstraintSettings();
  settings.mPoint1 = settings.mPoint2 = engine.point(joint.anchor);
  settings.mHingeAxis1 = settings.mHingeAxis2 = engine.vector(joint.axis);
  settings.mNormalAxis1 = settings.mNormalAxis2 = engine.vector(perpendicular(joint.axis));
  if (hasStops(joint)) {
    settings.mLimitsMin = Math.min(0, joint.min);
    settings.mLimitsMax = Math.max(0, joint.max);
  }
  const native = jolt.castObject(settings.Create(a.native, b.native), jolt.HingeConstraint);
  jolt.destroy(settings);
  system.AddConstraint(native);
  native.SetMotorState(jolt.EMotorState_Velocity);
  const motor = native.GetMotorSettings();
  return {
    native,
    position: () => native.GetCurrentAngle(),
    drive({ speed, limit }) {
      motor.mMinTorqueLimit = -limit;
      motor.mMaxTorqueLimit = limit;
      native.SetTargetAngularVelocity(speed);
    },
    pull: noSpring,
    effort: () => Math.abs(native.GetTotalLambdaMotor()),
    carried: () => readVector(native.GetTotalLambdaPosition()),
  };
}

export function sliderJoint(
  engine: Engine,
  a: SimBody,
  b: SimBody,
  joint: Joint,
  finger?: { readonly mass: number; readonly force: number },
): EngineJoint {
  const { jolt, system } = engine;
  const settings = new jolt.SliderConstraintSettings();
  settings.mAutoDetectPoint = false;
  settings.mPoint1 = settings.mPoint2 = engine.point(joint.anchor);
  settings.mSliderAxis1 = settings.mSliderAxis2 = engine.vector(joint.axis);
  settings.mNormalAxis1 = settings.mNormalAxis2 = engine.vector(perpendicular(joint.axis));
  settings.mLimitsMin = Math.min(0, joint.min);
  settings.mLimitsMax = Math.max(0, joint.max);
  const native = jolt.castObject(settings.Create(a.native, b.native), jolt.SliderConstraint);
  jolt.destroy(settings);
  system.AddConstraint(native);
  const motor = native.GetMotorSettings();
  if (finger) {
    const stiffness = fingerStiffness(finger.mass);
    const spring = motor.mSpringSettings;
    spring.mMode = jolt.ESpringMode_StiffnessAndDamping;
    spring.mStiffness = stiffness;
    spring.mDamping = 2 * FINGER_DAMPING * Math.sqrt(stiffness * finger.mass);
    motor.mMaxForceLimit = 3 * finger.force + FINGER_RESERVE;
    motor.mMinForceLimit = -motor.mMaxForceLimit;
  }
  native.SetMotorState(finger ? jolt.EMotorState_Position : jolt.EMotorState_Velocity);
  return {
    native,
    position: () => native.GetCurrentPosition(),
    drive({ speed, limit }) {
      motor.mMinForceLimit = -limit;
      motor.mMaxForceLimit = limit;
      native.SetTargetVelocity(speed);
    },
    pull: finger ? (position) => native.SetTargetPosition(position) : noSpring,
    effort: () => Math.abs(native.GetTotalLambdaMotor()),
    carried: notMeasured,
  };
}

/** Drag of an omni wheel's rollers, as a share of the weight on it (estimate). */
const ROLLER_DRAG = 0.04;

/**
 * Lets a wheel turn about z and spring a little up and down; everything else is rigid. The tread of
 * an omni wheel also moves along its axle: it stays where it grips the floor while the robot slides
 * past, and `RobotBodies.centreTreads` puts it back under the robot after every step.
 */
export function wheelJoint(
  engine: Engine,
  frame: SimBody,
  wheel: SimBody,
  at: Vec3,
  /** Kilograms of the robot that rest on this wheel. */
  load: number,
  slidesSideways: boolean,
): EngineJoint {
  const { jolt, system } = engine;
  const settings = new jolt.SixDOFConstraintSettings();
  settings.mPosition1 = settings.mPosition2 = engine.point(at);
  settings.mAxisX1 = settings.mAxisX2 = engine.vector([1, 0, 0]);
  settings.mAxisY1 = settings.mAxisY2 = engine.vector([0, 1, 0]);
  const upDown = jolt.SixDOFConstraintSettings_EAxis_TranslationY;
  const axle = jolt.SixDOFConstraintSettings_EAxis_RotationZ;
  settings.MakeFixedAxis(jolt.SixDOFConstraintSettings_EAxis_TranslationX);
  const sideways = jolt.SixDOFConstraintSettings_EAxis_TranslationZ;
  if (slidesSideways) {
    settings.MakeFreeAxis(sideways);
    settings.set_mMaxFriction(sideways, ROLLER_DRAG * load * GRAVITY);
  } else {
    settings.MakeFixedAxis(sideways);
  }
  settings.MakeFixedAxis(jolt.SixDOFConstraintSettings_EAxis_RotationX);
  settings.MakeFixedAxis(jolt.SixDOFConstraintSettings_EAxis_RotationY);
  settings.MakeFreeAxis(axle);
  settings.SetLimitedAxis(upDown, -1e-5, 1e-5);
  const spring = settings.get_mLimitsSpringSettings(upDown);
  spring.mMode = jolt.ESpringMode_StiffnessAndDamping;
  spring.mStiffness = (load * GRAVITY) / WHEEL_SAG;
  spring.mDamping = 2 * WHEEL_DAMPING * Math.sqrt(spring.mStiffness * load);
  const native = jolt.castObject(
    settings.Create(frame.native, wheel.native),
    jolt.SixDOFConstraint,
  );
  jolt.destroy(settings);
  system.AddConstraint(native);
  native.SetMotorState(axle, jolt.EMotorState_Velocity);
  const motor = native.GetMotorSettings(axle);
  return {
    native,
    position: () => 0,
    drive({ speed, limit }) {
      motor.mMinTorqueLimit = -limit;
      motor.mMaxTorqueLimit = limit;
      // Rolling forward turns the wheel backwards about z.
      native.SetTargetAngularVelocityCS(engine.vector([0, 0, -speed]));
    },
    pull: noSpring,
    effort: () => Math.abs(native.GetTotalLambdaMotorRotation().GetZ()),
    carried: notMeasured,
  };
}

/** The chain between two wheels of a side: both turn alike, whichever of them has the grip. */
export function chain(engine: Engine, one: SimBody, other: SimBody): Jolt.Constraint {
  const { jolt, system } = engine;
  const settings = new jolt.GearConstraintSettings();
  settings.mHingeAxis1 = settings.mHingeAxis2 = engine.vector([0, 0, 1]);
  // Two gears that mesh turn against each other. A chain does not.
  settings.mRatio = -1;
  const native = settings.Create(one.native, other.native);
  jolt.destroy(settings);
  system.AddConstraint(native);
  return native;
}
