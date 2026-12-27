/** One robot in the world: its body, its program, and the rescue when it is stuck. */
import { fromHeading, type Vec2, type Vec3 } from '../shared/math';
import { getRobot } from '../robots';
import { landingPoint, solidsOf } from '../robots/placing';
import type { RobotDefinition, Wheel } from '../robots/types';
import type { Team } from '../spec/field';
import { convexHull } from './geometry';
import type { SimBody } from './jolt/body';
import type { Engine } from './jolt/engine';
import { RobotBodies } from './jolt/robot';
import { bankOf, nearerBank, type Bank } from './rescue';
import { RobotController, type ControllerState } from './robot/controller';
import { HitCounter, type HitState } from './robot/hits';
import { corners } from './robot/kinematics';
import { apply, inverse } from '../shared/transform';
import type { RobotCommand, RobotStart, RobotState } from './types';

const RIM_POINTS = 16;

export interface UnitState {
  readonly controller: ControllerState;
  readonly bank: Bank;
  readonly rescueSteps: number | null;
  readonly hits: HitState | null;
}

export class RobotUnit {
  readonly team: Team;
  readonly body: RobotBodies;
  /** The parts that close around a piece, and the direction in which each of them opens. */
  readonly fingers: ReadonlyMap<SimBody, string>;
  /** Steps until a requested rescue is done. */
  rescueSteps: number | null = null;
  /** The bank it stood on last, before it began to climb the bumper. */
  bank: Bank;
  private readonly definition: RobotDefinition;
  private readonly controller: RobotController;
  private readonly landing: Vec3;
  /** Null in a world without breakdowns. */
  private readonly hits: HitCounter | null;
  /** Outer points of each body in its own frame, in the order of `body.bodies`. */
  private readonly outlines: readonly (readonly Vec3[])[];
  /** The drivetrain seen from above, once somebody has asked for it in this step. */
  private seen: readonly Vec2[] | null = null;

  constructor(
    engine: Engine,
    private readonly start: RobotStart,
    private readonly rate: number,
    breakdowns: boolean,
  ) {
    this.team = start.team;
    this.definition = getRobot(start.robotId);
    const { parts, wheels, joints, gripper } = this.definition;
    this.body = new RobotBodies(engine, this.definition, start.team);
    this.controller = new RobotController(this.definition, this.body, start.arm);
    this.landing = landingPoint(this.definition);
    this.hits = breakdowns ? new HitCounter(rate) : null;
    const { x, z, heading } = start.pose;
    this.body.place(
      { position: [x, 0, z], rotation: fromHeading(heading) },
      this.controller.startJoints,
    );
    this.bank = nearerBank(z);
    this.fingers = new Map(
      joints
        .filter(({ id }) => gripper.joints.includes(id))
        .map(({ child, axis }) => [this.body.part(child), axis.join()]),
    );
    this.outlines = [
      ...parts.map((part) => solidsOf(part).flatMap(corners)),
      ...wheels.map(rimPoints),
    ];
  }

  /** Orders the motors for the next step. A robot that is being rescued ignores its driver. */
  control(command: RobotCommand | null, dt: number): void {
    this.seen = null;
    this.controller.step(this.rescueSteps === null ? command : null, dt, this.hits?.broken);
  }

  beforeStep(): void {
    if (this.hits) this.body.beforeStep();
  }

  /** Looks for hard hits in the step that just ended. While the team repairs, nothing counts. */
  afterStep(dt: number): void {
    if (this.rescueSteps === null) this.hits?.step(this.body.push(dt));
    else this.hits?.pause();
  }

  /** The team mends what broke while it has the robot in its hands. */
  repair(): void {
    this.hits?.repair();
  }

  /** For good: brakes, holds still, and no longer waits for a rescue. */
  switchOff(): void {
    this.rescueSteps = null;
    this.controller.switchOff();
  }

  /** Remembers the bank as long as the robot stands clear of the bumper. */
  updateBank(): void {
    this.bank = bankOf(this.footprint()) ?? this.bank;
  }

  /** Corners of the drivetrain, wheels included, seen from above. */
  footprint(): readonly Vec2[] {
    return (this.seen ??= this.seenFromAbove((body) => body.ref.endsWith('drivetrain')));
  }

  /** The whole robot seen from above. */
  outline(): Vec2[] {
    return this.seenFromAbove(() => true);
  }

  /** Outer points of the whole robot in the robot frame. */
  localPoints(): Vec3[] {
    const back = inverse(this.body.transform);
    return this.points(() => true).map((point) => apply(back, point));
  }

  state(): RobotState {
    const { body, controller, rescueSteps } = this;
    const { position, rotation } = body.transform;
    const { part, toolPoint } = this.definition.gripper;
    return {
      team: this.team,
      robotId: this.start.robotId,
      position,
      rotation,
      velocity: body.frame.velocityAt(position),
      yawRate: body.frame.spin[1],
      drive: controller.driveOrder,
      joints: controller.joints(),
      gripClosed: controller.gripClosed,
      footprint: this.footprint(),
      wheels: body.wheels.map(({ position: [x, , z] }): Vec2 => [x, z]),
      toolPoint: apply(body.part(part).transform, toolPoint),
      landing: apply(body.transform, this.landing),
      current: controller.amperes,
      rescueIn: rescueSteps === null ? null : rescueSteps / this.rate,
      damage: this.hits?.damage ?? null,
    };
  }

  save(): UnitState {
    const { bank, rescueSteps } = this;
    const hits = this.hits?.save() ?? null;
    return { controller: this.controller.save(), bank, rescueSteps, hits };
  }

  load({ controller, bank, rescueSteps, hits }: UnitState): void {
    this.seen = null;
    if (hits) this.hits?.load(hits);
    this.controller.load(controller);
    this.bank = bank;
    this.rescueSteps = rescueSteps;
  }

  private seenFromAbove(which: (body: SimBody) => boolean): Vec2[] {
    return convexHull(this.points(which).map(([x, , z]): Vec2 => [x, z]));
  }

  private points(which: (body: SimBody) => boolean): Vec3[] {
    const { bodies, frame, wheels } = this.body;
    return bodies.flatMap((body, i) => {
      if (!which(body)) return [];
      // A turning wheel keeps its outline, so its points only follow the frame.
      const { rotation } = wheels.includes(body) ? frame : body;
      const place = { position: body.position, rotation };
      return this.outlines[i]!.map((point) => apply(place, point));
    });
  }
}

const rimPoints = ({ radius, width }: Wheel): Vec3[] =>
  Array.from({ length: RIM_POINTS }, (_, i) => (i * 2 * Math.PI) / RIM_POINTS).flatMap((angle) =>
    [-width / 2, width / 2].map((z): Vec3 => [
      radius * Math.cos(angle),
      radius * Math.sin(angle),
      z,
    ]),
  );
