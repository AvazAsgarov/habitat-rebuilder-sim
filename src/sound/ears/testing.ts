/** Plays something in the real physical world and listens to every picture of it. */
import { getRobot, ROBOTS } from '../../robots';
import type { Vec3 } from '../../shared/math';
import type { StartPose, Team } from '../../spec/field';
import { STRIDE } from '../../sim/frame';
import { IDLE, type PieceStart, type RobotCommand } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { PieceEars } from './piece-ears';
import { directionOf } from './places';
import { RobotEars, type Blow, type RobotNoise } from './robot-ears';

export const CLASS_BOT = ROBOTS[0]!.id;

export interface Heard extends Omit<RobotNoise, 'blows'> {
  readonly time: number;
}

export class Hall {
  readonly heard: Heard[] = [];
  readonly blows: (Blow & { readonly time: number })[] = [];
  readonly fromPieces: (Blow & { readonly time: number })[] = [];
  private readonly ears: RobotEars;
  private readonly pieceEars: PieceEars;
  private time = 0;

  private constructor(
    readonly world: PhysicsWorld,
    /** Pictures a second. */
    private readonly fps: number,
  ) {
    const { robots, pieces } = world.setup;
    this.ears = new RobotEars(getRobot(robots[0]!.robotId));
    this.pieceEars = new PieceEars(pieces.map(({ kind }) => kind));
  }

  static async open(
    poses: Partial<Record<Team, StartPose>>,
    { pieces = [] as PieceStart[], robotId = CLASS_BOT, fps = 60 } = {},
  ): Promise<Hall> {
    const robots = (Object.keys(poses) as Team[]).map((team) => {
      return { team, robotId, pose: poses[team]! };
    });
    return new Hall(await PhysicsWorld.create({ pieces, robots }), fps);
  }

  /** The command is for the first robot. */
  play(seconds: number, command: Partial<RobotCommand> = {}): this {
    const { world, fps, ears, pieceEars } = this;
    const [first] = world.setup.robots;
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      for (let k = 0; k < world.rate / fps; k++) {
        world.step({ [first!.team]: { ...IDLE, ...command, pose: i + k ? null : command.pose } });
      }
      this.time += 1 / fps;
      const { time } = this;
      const { pieces, robots } = world.frame();
      const { blows, ...noise } = ears.hear(robots[0]!, 1 / fps, robots.slice(1));
      this.heard.push({ ...noise, time });
      this.blows.push(...blows.map((blow) => ({ ...blow, time })));
      const hands = world.setup.robots.map(({ robotId }, k) => handOf(robots[k]!, robotId));
      this.fromPieces.push(
        ...pieceEars.hear(pieces, 1 / fps, hands).map((blow) => ({ ...blow, time })),
      );
    }
    return this;
  }

  /** Forgets what was heard, not what was seen. */
  hush(): this {
    this.heard.length = this.blows.length = this.fromPieces.length = 0;
    return this;
  }

  most(what: Exclude<keyof RobotNoise, 'blows' | 'holds'>): number {
    return Math.max(...this.heard.map((noise) => Math.abs(noise[what])));
  }

  leave(): void {
    this.world.dispose();
  }
}

function handOf(values: Float32Array, robotId: string): Vec3 {
  const { parts, gripper } = getRobot(robotId);
  const hand = parts.findIndex(({ id }) => id === gripper.part);
  const reach = directionOf(values, hand, gripper.toolPoint);
  const at = hand * STRIDE;
  return [values[at]! + reach[0], values[at + 1]! + reach[1], values[at + 2]! + reach[2]];
}
