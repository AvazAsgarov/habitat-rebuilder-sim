/** Measures every piece that comes to rest in the container, and ends the drill when it cannot go on. */
import { TREE } from '../../control/bot/stacks';
import type { Action } from '../../control/types';
import { getRobot } from '../../robots';
import type { ReadyPose } from '../../robots/types';
import { graspedBy, isLifting, isOpening } from '../../rules/hands';
import { LASTS_SECONDS } from '../../rules/limits';
import { findStacks } from '../../rules/stacks';
import { StateView } from '../../rules/state-view';
import { isUpright } from '../../rules/support';
import { containerAt } from '../../rules/zones';
import type { Vec2 } from '../../shared/math';
import type { PieceState, RobotState, WorldState } from '../../sim/types';
import { CONTAINER, type FloorRect } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import type { DrillJudge, DrillOutcome, DrillStatus, Instruction, Mark } from '../drill';
import { breakOf } from '../foul';
import { outOfPlay } from '../out-of-play';
import { RestingPieces } from '../resting-pieces';
import type { SessionOptions } from '../types';
import { Hover, type Landing } from './hover';
import { layoutOf, LOOSE_PIECES, STANDING, type Layout } from './layout';
import { roomToPiece, roomToWalls, tightest, type Room } from './room';
import * as words from './words';

/** The hand is down when it is no farther than this from the place where it lets go, in metres. */
const IS_DOWN = 0.01;
/** Whoever lets go from higher up than this should hear about it. */
const TOO_HIGH = 0.03;

export class PrecisionJudge implements DrillJudge {
  outcome: DrillOutcome | null = null;
  private readonly hover: Hover;
  private readonly layout: Layout;
  private readonly resting = new RestingPieces();
  private view: StateView | null = null;
  private grasped: ReadonlySet<number> = new Set();
  /** The load over the container, as long as the hand is closed. */
  private load: Landing | null = null;
  /** How far the hand still had to go down when each piece was last in it, over the container. */
  private readonly letGoFrom = new Map<number, number>();
  /** The room of each piece where it came to rest. */
  private readonly rooms = new Map<number, Room>();
  /** The smallest room so far, and the piece that has it. */
  private least: (Room & { readonly id: number }) | null = null;
  /** When every resting piece was last in a good place. A single step can miss a contact. */
  private fineAt = 0;

  constructor(
    private readonly options: SessionOptions,
    /** Closer than this, in millimetres, is closer than a student should risk. */
    private readonly risky: number,
  ) {
    this.hover = new Hover(getRobot(options.robotId));
    this.layout = layoutOf(options);
  }

  update(state: WorldState): void {
    const view = this.look(state);
    const touched = view.onRobot[this.options.team];
    const arrived = this.resting.update(state, (id) =>
      this.grasped.has(id) ? 'held' : touched.has(id) ? 'touched' : 'free',
    );
    this.outcome ??=
      this.breakdown(state) ??
      this.measure(view, arrived) ??
      this.problem(view) ??
      this.success(view);
  }

  finish(state: WorldState): DrillOutcome {
    return (this.outcome ??= this.decide(this.look(state)));
  }

  private decide(view: StateView): DrillOutcome {
    const placed = this.placed(view).map(({ id }) => id);
    if (placed.length < LOOSE_PIECES.length) {
      return { value: null, because: words.unfinished(placed.length, LOOSE_PIECES.length) };
    }
    return this.measure(view, placed) ?? this.result();
  }

  get status(): DrillStatus {
    const { view, least, outcome } = this;
    const placed = view ? this.placed(view) : [];
    return {
      ...(outcome ? { task: outcome.because } : this.instruction(placed)),
      done: placed.filter(({ id }) => this.resting.has(id)).length,
      of: LOOSE_PIECES.length,
      value: outcome ? outcome.value : least && least.mm,
      marks: view ? this.marks(view, placed) : [this.goal([])],
    };
  }

  private look(state: WorldState): StateView {
    this.view = new StateView(state);
    this.grasped = graspedBy(this.view, this.options.team);
    this.load = this.hovering(this.view);
    const height = this.load?.way;
    for (const id of this.grasped) {
      if (height !== undefined) this.letGoFrom.set(id, height);
      else if (this.isClosed(this.view)) this.letGoFrom.delete(id);
    }
    return this.view;
  }

  private robotIn({ state }: StateView): RobotState {
    return state.robots.find(({ team }) => team === this.options.team)!;
  }

  private isClosed(view: StateView): boolean {
    return this.robotIn(view).gripClosed;
  }

  private breakdown({ robots }: WorldState): DrillOutcome | null {
    const because = breakOf(robots.find(({ team }) => team === this.options.team)!);
    return because ? { value: null, because } : null;
  }

  /** The tree is finished as soon as every piece of it has come to rest. */
  private success(view: StateView): DrillOutcome | null {
    const isDone =
      LOOSE_PIECES.every((id) => this.resting.has(id)) &&
      this.placed(view).length === LOOSE_PIECES.length;
    return isDone ? this.result() : null;
  }

  private result(): DrillOutcome {
    const { id, mm, to } = this.least!;
    const height = this.tooHigh(id);
    return { value: mm, because: height ? words.goDownFirst(height) : words.LEAST_ROOM[to] };
  }

  /** From how far up a piece was let go, in metres, if that was too high. */
  private tooHigh(id: number): number | null {
    const height = this.letGoFrom.get(id) ?? 0;
    return height > TOO_HIGH ? height : null;
  }

  /** What went wrong with a piece. When it fell a long way, that is where it began. */
  private explain(id: number, what: string): string {
    const height = this.tooHigh(id);
    return height ? words.letGo(height, what) : what;
  }

  /** The student's pieces that stand in their tree. */
  private placed(view: StateView): PieceState[] {
    return this.inTrees(view)
      .filter((id) => LOOSE_PIECES.includes(id))
      .map((id) => view.piece(id));
  }

  /** Every piece that stands where it belongs, in one of the two trees. */
  private inTrees(view: StateView): number[] {
    const { container } = this.layout;
    const inside = view.state.pieces.filter((piece) => this.isInside(piece)).map(({ id }) => id);
    const stacks = findStacks(view, container, inside, this.grasped);
    return stacks
      .slice(0, 2)
      .flatMap(({ first, second, cone }) => [first, second, cone])
      .filter((id) => id !== null);
  }

  private isInside({ position: [x, , z] }: PieceState): boolean {
    return containerAt(x, z) === this.layout.container;
  }

  /** A piece rests where it ends the drill. */
  private problem(view: StateView): DrillOutcome | null {
    const inTrees = this.inTrees(view);
    const because = view.state.pieces
      .filter(({ id }) => this.resting.has(id))
      .map((piece) => this.complaint(piece, inTrees))
      .find((complaint) => complaint !== null);
    const { time } = view.state;
    if (!because) this.fineAt = time;
    return because && time - this.fineAt >= LASTS_SECONDS ? { value: null, because } : null;
  }

  private complaint(piece: PieceState, inTrees: readonly number[]): string | null {
    if (inTrees.includes(piece.id)) return null;
    if (STANDING.includes(piece.id)) return words.TREE_FELL;
    const what = this.isInside(piece)
      ? isUpright(piece)
        ? words.misplaced(piece)
        : words.fell(piece)
      : outOfPlay(piece, this.options.team);
    return what && this.explain(piece.id, what);
  }

  /** Notes the room of pieces that have come to rest. A touch ends the drill: 0 cannot get better. */
  private measure(view: StateView, arrived: readonly number[]): DrillOutcome | null {
    for (const id of arrived) {
      const piece = view.piece(id);
      if (!this.isInside(piece) || !isUpright(piece)) continue;
      const room = tightest(this.roomsOf(piece, this.others(view, id)))!;
      const isTouching =
        view.wallsAt(id).includes(this.layout.container) ||
        this.others(view, id).some((other) => view.neighbours(id).includes(other.id));
      const measured = isTouching ? { ...room, mm: 0 } : room;
      this.rooms.set(id, measured);
      if (!this.least || measured.mm < this.least.mm) this.least = { ...measured, id };
      if (measured.mm === 0) {
        return { value: 0, because: this.explain(id, words.touches(piece, room.to)) };
      }
    }
    return null;
  }

  /** The pieces of the other tree in the container. */
  private others(view: StateView, id: number): PieceState[] {
    const ids = STANDING.includes(id) ? LOOSE_PIECES : STANDING;
    return ids.map((other) => view.piece(other)).filter((other) => this.isInside(other));
  }

  private roomsOf(piece: PieceState, others: readonly PieceState[]): Room[] {
    return [
      ...roomToWalls(piece, this.layout.container),
      ...others.map((other) => roomToPiece(piece, other)),
    ];
  }

  private instruction(placed: readonly PieceState[]): Instruction {
    const { view, load } = this;
    if (load) {
      if (!fitsOn(placed, load.pieces)) {
        return { task: words.tooEarly(missingUnder(placed, load.pieces)) };
      }
      const isDown = load.way <= IS_DOWN && !isLifting(this.robotIn(view!));
      if (isDown) return { task: words.TASK.open, keys: ['grip'] };
      return { task: words.TASK.down, keys: [this.key(this.hover.poseAfter(placed.length))] };
    }
    if (view && this.isHandInTheWay(view)) {
      if (isOpening(view.state, this.options.team)) return { task: words.TASK.opening, keys: [] };
      return { task: words.TASK.leave, keys: [this.key('carry')] };
    }
    return { task: placed.length > 0 ? words.TASK.next : words.TASK.begin };
  }

  /** On the hard level the arm moves by hand and there are no ready positions. */
  private key(pose: ReadyPose): Action {
    if (this.options.level !== 'hard') return `pose:${pose}`;
    return pose === 'carry' ? 'arm-up' : 'arm-down';
  }

  /** A piece has been let go, and the open hand is still around it. */
  private isHandInTheWay(view: StateView): boolean {
    if (this.isClosed(view)) return false;
    const inside = LOOSE_PIECES.filter((id) => this.isInside(view.piece(id)));
    const [x, y, z] = this.robotIn(view).toolPoint;
    const isIn = y < CONTAINER.height && containerAt(x, z) === this.layout.container;
    return inside.some((id) => isIn || !this.resting.has(id));
  }

  private hovering(view: StateView): Landing | null {
    if (this.grasped.size === 0 || !this.isClosed(view)) return null;
    const load = [...this.grasped].map((id) => view.piece(id));
    const landing = this.hover.landing(this.robotIn(view), load, this.placed(view));
    return landing.pieces.some((piece) => this.isInside(piece)) ? landing : null;
  }

  private marks(view: StateView, placed: readonly PieceState[]): Mark[] {
    const load = this.load?.pieces;
    // Rulers would say that this load belongs here.
    if (load && fitsOn(placed, load)) {
      const standing = this.others(view, LOOSE_PIECES[0]!);
      const rooms = load.flatMap((piece) => this.roomsOf(piece, standing));
      return this.onEachSide(rooms).map((room) => this.ruler(room));
    }
    const closest = tightest(placed.flatMap(({ id }) => this.rooms.get(id) ?? []));
    return [this.goal(placed), ...(closest ? [this.ruler(closest)] : [])];
  }

  /** The smallest room on each side. On one side the other tree stands before the wall. */
  private onEachSide(rooms: readonly Room[]): Room[] {
    const behindTree = this.layout.freeEnd === 1 ? 'left' : 'right';
    return (['tree', 'left', 'right', 'front', 'back'] as const)
      .filter((side) => side !== behindTree)
      .flatMap((side) => tightest(rooms.filter(({ to }) => to === side)) ?? []);
  }

  private ruler({ start, end, mm }: Room): Mark {
    return { kind: 'room', from: start, to: end, mm, tight: mm < this.risky };
  }

  /** Around the best spot, or around the pieces that stand there already. */
  private goal(placed: readonly PieceState[]): Mark {
    const top = placed.at(-1);
    const [x, z]: Vec2 = top ? [top.position[0], top.position[2]] : this.layout.best;
    const area: FloorRect = {
      minX: x - BLOCK.radius,
      maxX: x + BLOCK.radius,
      minZ: z - BLOCK.radius,
      maxZ: z + BLOCK.radius,
    };
    return { kind: 'goal', area };
  }
}

/** The load is what the tree needs next, from the bottom up. */
function fitsOn(placed: readonly PieceState[], load: readonly PieceState[]): boolean {
  const kinds = [...load].sort((a, b) => a.position[1] - b.position[1]).map(({ kind }) => kind);
  return kinds.every((kind, i) => kind === TREE[placed.length + i]);
}

/** Blocks that have to come first. */
function missingUnder(placed: readonly PieceState[], load: readonly PieceState[]): number {
  const isBlock = ({ kind }: Pick<PieceState, 'kind'>): boolean => kind === 'block';
  const blocks = TREE.filter((kind) => kind === 'block').length;
  return blocks - [...placed, ...load].filter(isBlock).length;
}
