/** Follows one decision with the keys of a student, to measure what it is worth. */
import { Autopilot, type AutopilotOptions, type Accuracy } from '../../control/autopilot';
import { aimAt, pickUp } from '../../control/autopilot/carrying';
import { bringHand, follow } from '../../control/autopilot/driving';
import { pressAll, putDown, setGrip } from '../../control/autopilot/hand';
import { KeyDriver } from '../../control/autopilot/key-driver';
import { DEFAULTS } from '../../control/autopilot/options';
import type { Keys } from '../../control/autopilot/player';
import { wayToPiece, wayToSpot } from '../../control/autopilot/route';
import { beside, canBeTaken, inHand } from '../../control/autopilot/sight';
import { firstPose, takeOne } from '../../control/autopilot/trips';
import { getRobot } from '../../robots';
import { toolPointIn } from '../../robots/placing';
import type { ReadyPose, RobotDefinition } from '../../robots/types';
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONTAINER, type Team } from '../../spec/field';
import { BLOCK, pieceHeight, type PieceKind } from '../../spec/pieces';
import type { DrillPilot } from '../testing/play-drill';
import type { SessionOptions } from '../types';
import { containerOf, inContainer, onFloor, type Place } from './field';
import { SECONDS, type Job } from './situation';

type Put = Extract<Job, { readonly put: PieceKind }>;

/** What is on top of a stack lies less than this beside its place, in metres. */
const ON_STACK = 0.035;
/** This close to the right height will do, in metres. The rest is done by hand. */
const CLOSE = 0.006;
/** The hand stops this much above the right height, because the arm goes on a little. */
const ARM_RUNS_ON = 0.004;
/** Seconds after which going down does not help any more. */
const PATIENCE = 1;
/** So often it stops to think on the way back to the next piece. The exact driver never does. */
const THOUGHTS = 6;
/** After so many misses a person gives up on a piece. */
const TRIES = 3;
/**
 * One lost piece decides these 30 seconds, so it looks twice as closely as in a whole match. A block
 * that touches the side of a tube with rollers can turn on its edge, and then it earns nothing.
 */
const CARE = { ...DEFAULTS.care, exact: DEFAULTS.care.exact / 2 };
/** More misses than any driver accepts: such a piece is out of the question. */
const NEVER = 99;

export function followPlan(
  plan: readonly Job[],
  { robotId, team, pace = 'full' }: SessionOptions,
  accuracy: Accuracy,
  seed: number,
): DrillPilot {
  const robot = getRobot(robotId);
  const options = { ...accuracy, seed, pace, care: CARE, seconds: SECONDS };
  const [first] = plan;
  if (!first || !('tree' in first)) return new Follower(robot, team, plan, options);
  const [x, z] = inContainer(team, first.tree);
  const places = [{ container: containerOf(team, first.tree), x, z }];
  return new Autopilot(robot, team, { ...options, places });
}

class Follower extends KeyDriver {
  constructor(
    private readonly robot: RobotDefinition,
    private readonly side: Team,
    private readonly plan: readonly Job[],
    options: Partial<AutopilotOptions>,
  ) {
    super(robot, side, options);
  }

  protected override *play(): Keys {
    const { player } = this;
    let [start, taken, needs] = [0, 0, 0];
    for (const job of this.plan) {
      if ('take' in job) {
        // What it still holds at the end costs points, so it starts no trip that is longer than that.
        if (player.options.seconds - player.time < needs) return;
        start = player.time;
        yield* this.take(job.take);
        taken = player.time;
      } else if ('put' in job) {
        yield* this.put(job);
        // The first trip can begin right beside the piece. All others go there and back.
        const thereAndBack = 2 * (player.time - taken);
        needs = Math.max(player.time - start, thereAndBack) + THOUGHTS * player.options.pause;
      } else if ('backTo' in job) yield* this.backTo(job.backTo);
      else yield* putDown(player);
    }
  }

  private *backTo(place: Place): Keys {
    const { player } = this;
    const to = aimAt(player, onFloor(this.side, place));
    yield* follow(player, [{ to, backwards: true }]);
  }

  private *take(id: number): Keys {
    const { player } = this;
    for (let tries = 0; tries < TRIES && !inHand(player).has(id); tries++) {
      // After a miss it is closed.
      yield* setGrip(player, false);
      const piece = player.state.pieces[id]!;
      if (canBeTaken(piece)) yield* this.fetch(piece);
      else yield* this.liftOut(piece);
    }
  }

  /** From the mat. */
  private *fetch({ id, kind }: PieceState): Keys {
    const { player } = this;
    const take = takeOne(kind);
    const others = player.state.pieces.filter((piece) => piece.id !== id);
    const missed = new Map(others.map((piece) => [piece.id, NEVER]));
    const choice = wayToPiece(player, { kind, pose: firstPose(take.press), holding: 0, missed });
    if (choice) yield* pickUp(player, take, choice);
  }

  /** From a container. */
  private *liftOut({ kind, position: [x, , z] }: PieceState): Keys {
    yield* this.reachOver([x, z], this.poseFor(kind, 0));
    yield* pressAll(this.player, [this.poseFor(kind, 0), 'grip', 'carry']);
  }

  private *put({ put: kind, at, on }: Put): Keys {
    const { player } = this;
    const pose = this.poseFor(kind, on);
    yield* this.reachOver(this.topOf(inContainer(this.side, at)), pose);
    const held = player.state.pieces.find((one) => one.kind === kind && inHand(player).has(one.id));
    const height = this.heightFor(kind, on);
    if (Math.abs(this.heightIn(pose) - height) < CLOSE) {
      yield* pressAll(player, [pose]);
    } else {
      yield* player.think();
      while (player.own.toolPoint[1] > height + ARM_RUNS_ON) yield* player.hold('arm-down');
      yield* player.wait(0.2);
    }
    yield* pressAll(player, ['grip']);
    if (held) yield* this.letStand(held, CONTAINER.floor + on * BLOCK.height);
    yield* pressAll(player, ['carry']);
  }

  /**
   * The closed tube of Roller Tube cannot go around a stack, so a cone falls 2 cm out of it and may
   * lean on a roller. When the open tube goes down a little more, the cone stands up.
   */
  private *letStand({ id, kind }: PieceState, ground: number): Keys {
    const { player } = this;
    const gap = (): number => player.state.pieces[id]!.position[1] - pieceHeight(kind) / 2 - ground;
    if (gap() < CLOSE) return;
    yield* player.think();
    const end = player.time + PATIENCE;
    while (gap() > CLOSE / 2 && player.time < end) yield* player.hold('arm-down');
    yield* player.wait(0.2);
  }

  /** Drives until the hand is over a spot in a container. */
  private *reachOver(spot: Vec2, pose: ReadyPose): Keys {
    const { player } = this;
    const route = wayToSpot(player, spot, pose);
    if (route) yield* follow(player, route.legs);
    yield* bringHand(player, aimAt(player, spot), player.shape.reach(pose));
  }

  /** What stands there already shows the place better than any plan. */
  private topOf([x, z]: Vec2): Vec2 {
    const [top] = this.player.state.pieces
      .filter((piece) => beside(piece, x, z) < ON_STACK)
      .sort((a, b) => b.position[1] - a.position[1]);
    return top ? [top.position[0], top.position[2]] : [x, z];
  }

  /** Height of the hand when it lets go of a piece on this many blocks. */
  private heightFor(kind: PieceKind, on: number): number {
    return this.heightIn(firstPose(takeOne(kind).press)) + CONTAINER.floor + on * BLOCK.height;
  }

  private heightIn(pose: ReadyPose): number {
    return toolPointIn(this.robot, pose)[1];
  }

  /** The ready position that comes closest to it. */
  private poseFor(kind: PieceKind, on: number): ReadyPose {
    const off = (pose: ReadyPose): number =>
      Math.abs(this.heightIn(pose) - this.heightFor(kind, on));
    return (['place-1', 'place-2', 'place-cone'] as const).reduce((best, pose) =>
      off(pose) < off(best) ? pose : best,
    );
  }
}
