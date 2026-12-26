/**
 * How heavy each foam piece counts for the engine. A robot weighs thousands of times as much as a
 * cone, and the engine would let it push the cone through the mat or a wall. So a piece at a robot
 * counts as heavier: docs/design/physics-notes.md has the rules.
 *
 * Nothing here knows the engine. contacts.ts says what touches what, and gets the masses back.
 */
import { dot, type Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';

/** The part of its pressed mass with which a loose piece counts where it is pushed level. */
const SIDEWAYS = 0.05;
/** What a piece between a robot and a wall or another robot counts as, kg. */
const PINNED_MASS = 2;
/**
 * A piece is held from behind where it is pushed at least this much that way: 1 is straight at it.
 * Pushed less that way, it is held in part.
 */
const FROM_BEHIND = 0.3;
/** The part of its mass that a piece passes on to its neighbours. The solver copes with ten to one. */
const PASSED_ON = 0.1;
/**
 * From one step to the next, a piece gets lighter by this factor at most. The engine starts from the
 * pushes of the last step. A cone that counted as 2 kg and had its 4 g again at once got them all, and
 * threw a robot away at 48 m/s.
 */
const LIGHTER_AT_MOST = 2;

/** What can hold a piece. `fixed` is a wall or whatever else holds it from the side. */
export type Holder = 'fixed' | 'floor' | Team;
/** One bit for each, so that one look at all pieces finds everything that holds them. */
const BIT: Readonly<Record<Holder, number>> = { fixed: 1, floor: 2, blue: 4, red: 8 };
/** What holds a piece against the push of this robot. */
const AGAINST: Readonly<Record<Team, number>> = {
  blue: BIT.fixed | BIT.red,
  red: BIT.fixed | BIT.blue,
};

/** A piece touches a holder, or another piece with this number. `way` points there. */
export interface Lean {
  readonly piece: number;
  readonly on: Holder | number;
  readonly way: Vec3;
}
/** With the bits of everything that holds the piece there, directly or through a row of pieces. */
interface HeldLean extends Lean {
  by: number;
}

/** How a robot pushes a piece. */
export interface RobotPush {
  readonly robot: Team;
  /** From the robot to the piece. */
  readonly way: Vec3;
  /** What a piece counts as when this part of the robot stands on it, kg. */
  readonly pressedMass: number;
  /** The robot presses it down on the floor. */
  readonly isPressed: boolean;
  /** No claw holds it, and none pushes it. */
  readonly isLoose: boolean;
}

export interface SavedMasses {
  readonly leans: readonly Lean[];
  readonly asked: ReadonlyMap<number, number>;
  readonly now: ReadonlyMap<number, number>;
}

/** Pieces are known by their numbers. `own` has the real mass of each, kg. */
export class PieceMasses {
  /** What touches what in this step. */
  private leans: Lean[] = [];
  /** The same of the step before, for each piece. */
  private held: ReadonlyMap<number, readonly HeldLean[]> = new Map();
  /** What the pieces at a robot have to count as in the next step. */
  private asked = new Map<number, number>();
  /** What they count as in this step. */
  private now: ReadonlyMap<number, number> = new Map();

  constructor(private readonly own: readonly number[]) {}

  /**
   * Starts a step. `touching` are the pairs of pieces that touch. Gives the mass of every piece that
   * counts as heavier now or did so in the step before.
   */
  begin(touching: readonly (readonly [number, number])[]): ReadonlyMap<number, number> {
    this.held = holdersOf(this.leans);
    const asked = new Map(this.asked);
    for (const [piece, mass] of this.now) {
      const lighter = mass / LIGHTER_AT_MOST;
      if (lighter > Math.max(this.own[piece]!, asked.get(piece) ?? 0)) asked.set(piece, lighter);
    }
    const before = this.now;
    this.now = this.passedOn(asked, touching);
    this.leans = [];
    this.asked = new Map();
    const pieces = new Set([...before.keys(), ...this.now.keys()]);
    return new Map(Array.from(pieces, (piece) => [piece, this.of(piece)]));
  }

  /** What a piece counts as in this step. */
  of(piece: number): number {
    return this.now.get(piece) ?? this.own[piece]!;
  }

  lean(lean: Lean): void {
    this.leans.push(lean);
  }

  /**
   * Ends a step. After going back in time the engine reports the same contacts in another order. The
   * masses do not depend on it, but whoever compares two moments wants to find the same list.
   */
  end(): void {
    this.leans.sort(inOrder);
  }

  /** What a piece counts as in the next step: the most that anything at it asks for. */
  ask(piece: number, mass: number): void {
    if (mass > (this.asked.get(piece) ?? 0)) this.asked.set(piece, mass);
  }

  /** In the next step the piece counts at least as it does now. */
  keep(piece: number): void {
    this.ask(piece, this.now.get(piece) ?? 0);
  }

  /**
   * The mass that keeps a piece from being pushed into the floor or a wall by a robot.
   *
   * The piece counts as that heavy in everything it touches, also against the floor and its
   * neighbours, or the robot would feel their friction many times too strong. When only the push of
   * the robot counted that way, twelve cones in a block stopped a robot.
   *
   * A piece in a claw keeps its own mass. If the claw presses it down and also closes around it, it
   * counts the same for the whole claw. Rollers have to pull a piece up, and so heavy a piece would
   * not move.
   *
   * Nothing sinks into the floor from a level push, so there a piece counts less. A wall behind it has
   * to stop the whole robot, within a step. With less mass the robot would push the tip of a cone
   * through the wall, or its base down into the mat. The same goes for pieces in a row up to a wall,
   * and for another robot behind the piece. A cone that only slides along the wall is not held: when
   * it counted as much, it took half the speed of a robot.
   */
  at(piece: number, push: RobotPush): number {
    const { pressedMass, isPressed, isLoose, way } = push;
    if (!isPressed && !isLoose) return this.own[piece]!;
    // 1 when the robot is on top of it, -1 when it is under it.
    const above = -way[1];
    const share = isPressed ? 1 : SIDEWAYS + (1 - SIDEWAYS) * Math.max(0, above);
    const held = isLoose ? this.heldShare(piece, push) : 0;
    return Math.max(pressedMass * share, PINNED_MASS * held);
  }

  /**
   * How much of a push something takes that holds the piece, now or in the step before: 1 when it is
   * behind the piece, 0 when the piece only slides along it. The engine looks at fixed things first,
   * so those of this step are complete when it comes to the robots.
   */
  private heldShare(piece: number, { robot, way: push }: RobotPush): number {
    const ways = [
      ...(this.held.get(piece) ?? []).filter(({ by }) => (by & AGAINST[robot]) !== 0),
      ...this.leans.filter((lean) => lean.piece === piece && lean.on === 'fixed'),
    ];
    return Math.min(1, Math.max(0, ...ways.map(({ way }) => dot(way, push))) / FROM_BEHIND);
  }

  /**
   * A robot also presses on what lies under its piece or behind it. So a piece counts at least a
   * tenth of what a touching one counts, from piece to piece through a whole heap. In a row up to a
   * wall or to the other robot, and in a stack down to the floor, each piece carries the whole push.
   * There all count the same.
   */
  private passedOn(
    masses: ReadonlyMap<number, number>,
    touching: readonly (readonly [number, number])[],
  ): ReadonlyMap<number, number> {
    if (masses.size === 0) return masses;
    const all = new Map(masses);
    const rows = [...this.held.values()].flat().filter(({ by }) => by !== 0);
    const ways: (readonly [from: number, to: number, share: number])[] = [
      ...touching.flatMap(([a, b]) => [[a, b, PASSED_ON] as const, [b, a, PASSED_ON] as const]),
      ...rows.flatMap(({ piece, on }) => (typeof on === 'number' ? [[piece, on, 1] as const] : [])),
    ];
    let isDone = false;
    while (!isDone) {
      isDone = true;
      for (const [from, to, share] of ways) {
        const mass = share * (all.get(from) ?? 0);
        if (mass <= (all.get(to) ?? this.own[to]!)) continue;
        all.set(to, mass);
        isDone = false;
      }
    }
    return all;
  }

  save(): SavedMasses {
    return { leans: [...this.leans], asked: new Map(this.asked), now: this.now };
  }

  /** Gives the pieces that counted as heavier until now and do not any more. */
  load({ leans, asked, now }: SavedMasses): readonly number[] {
    const freed = [...this.now.keys()].filter((piece) => !now.has(piece));
    this.leans = [...leans];
    this.asked = new Map(asked);
    this.now = now;
    return freed;
  }
}

function inOrder(a: Lean, b: Lean): number {
  if (a.piece !== b.piece) return a.piece - b.piece;
  if (a.on !== b.on) return String(a.on) < String(b.on) ? -1 : 1;
  return a.way[0] - b.way[0] || a.way[1] - b.way[1] || a.way[2] - b.way[2];
}

/** Something holds the pieces that lean on it, and these hold the ones that lean on them the same way. */
function holdersOf(leans: readonly Lean[]): ReadonlyMap<number, readonly HeldLean[]> {
  const ofPiece = new Map<number, HeldLean[]>();
  for (const lean of leans) {
    const held = { ...lean, by: typeof lean.on === 'number' ? 0 : BIT[lean.on] };
    const others = ofPiece.get(lean.piece);
    if (others) others.push(held);
    else ofPiece.set(lean.piece, [held]);
  }
  const all = [...ofPiece.values()].flat();
  let isDone = false;
  while (!isDone) {
    isDone = true;
    for (const lean of all) {
      if (typeof lean.on !== 'number') continue;
      for (const next of ofPiece.get(lean.on) ?? []) {
        const isKnown = (next.by & ~lean.by) === 0;
        if (isKnown || dot(lean.way, next.way) <= FROM_BEHIND) continue;
        lean.by |= next.by;
        isDone = false;
      }
    }
  }
  return ofPiece;
}
