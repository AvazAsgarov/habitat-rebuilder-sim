/** Measures every piece that comes to rest in the container, and ends the drill when it cannot go on. */
import { TREE } from '../../control/bot/stacks';
import { getRobot } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import { graspedBy } from '../../rules/hands';
import { LASTS_SECONDS } from '../../rules/limits';
import { findStacks } from '../../rules/stacks';
import { StateView } from '../../rules/state-view';
import { isUpright } from '../../rules/support';
import { containerAt } from '../../rules/zones';
import type { Vec2 } from '../../shared/math';
import type { PieceState, WorldState } from '../../sim/types';
import type { FloorRect } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import type { DrillJudge, DrillOutcome, DrillStatus, Mark } from '../drill';
import { breakOf } from '../foul';
import { outOfPlay } from '../out-of-play';
import { RestingPieces } from '../resting-pieces';
import type { SessionOptions } from '../types';
import { whereItLands } from './hover';
import { layoutOf, LOOSE_PIECES, STANDING, type Layout } from './layout';
import { roomToPiece, roomToWalls, tightest, type Room } from './room';
import * as words from './words';

export class PrecisionJudge implements DrillJudge {
  outcome: DrillOutcome | null = null;
  private readonly robot: RobotDefinition;
  private readonly layout: Layout;
  private readonly resting = new RestingPieces();
  private view: StateView | null = null;
  private grasped: ReadonlySet<number> = new Set();
  /** The room of each piece where it came to rest. */
  private readonly rooms = new Map<number, Room>();
  /** The smallest room so far. */
  private least: Room | null = null;
  /** When every resting piece was last in a good place. A single step can miss a contact. */
  private fineAt = 0;

  constructor(
    private readonly options: SessionOptions,
    /** Closer than this, in millimetres, is closer than a student should risk. */
    private readonly risky: number,
  ) {
    this.robot = getRobot(options.robotId);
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
      task: outcome?.because ?? this.task(placed),
      done: placed.filter(({ id }) => this.resting.has(id)).length,
      of: LOOSE_PIECES.length,
      value: outcome ? outcome.value : least && least.mm,
      marks: view ? this.marks(view, placed) : [this.goal([])],
    };
  }

  private look(state: WorldState): StateView {
    this.view = new StateView(state);
    this.grasped = graspedBy(this.view, this.options.team);
    return this.view;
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
    const { mm, to } = this.least!;
    return { value: mm, because: words.LEAST_ROOM[to] };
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
    if (!this.isInside(piece)) return outOfPlay(piece, this.options.team);
    return isUpright(piece) ? words.misplaced(piece) : words.fell(piece);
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
      if (!this.least || measured.mm < this.least.mm) this.least = measured;
      if (measured.mm === 0) return { value: 0, because: words.touches(piece, room.to) };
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

  private task(placed: readonly PieceState[]): string {
    const { view } = this;
    const load = view ? this.hovering(view, placed) : [];
    if (load.length > 0) {
      return fitsOn(placed, load) ? words.TASK.aim : words.tooEarly(missingUnder(placed, load));
    }
    const isLetGo = (id: number): boolean =>
      !this.grasped.has(id) && !this.resting.has(id) && this.isInside(view!.piece(id));
    if (view && LOOSE_PIECES.some(isLetGo)) return words.TASK.leave;
    return placed.length > 0 ? words.TASK.next : words.TASK.begin;
  }

  /** The load over the container, moved to where it will stand. */
  private hovering(view: StateView, placed: readonly PieceState[]): PieceState[] {
    const load = [...this.grasped].map((id) => view.piece(id));
    if (load.length === 0) return [];
    const state = view.state.robots.find(({ team }) => team === this.options.team)!;
    const landed = whereItLands(this.robot, state, load, placed);
    return landed.some((piece) => this.isInside(piece)) ? landed : [];
  }

  private marks(view: StateView, placed: readonly PieceState[]): Mark[] {
    const load = this.hovering(view, placed);
    // Rulers would say that this load belongs here.
    if (load.length > 0 && fitsOn(placed, load)) {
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
