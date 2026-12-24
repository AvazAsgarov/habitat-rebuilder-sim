import type { BodyRef, PieceState, WorldState } from '../sim/types';
import { CONTAINER_SPOTS, type Team } from '../spec/field';

type Body =
  | { readonly kind: 'piece'; readonly id: number }
  /** `container` is the position in CONTAINER_SPOTS. */
  | { readonly kind: 'container'; readonly container: number; readonly part: 'wall' | 'floor' }
  | { readonly kind: 'robot'; readonly team: Team; readonly part: 'drivetrain' | 'mechanism' }
  | { readonly kind: 'ground' }
  | { readonly kind: 'perimeter' };

/** The names never change and there are few of them, so each is taken apart only once. */
const bodies = new Map<BodyRef, Body>();

function bodyOf(ref: BodyRef): Body {
  let body = bodies.get(ref);
  if (!body) {
    body = parse(ref);
    bodies.set(ref, body);
  }
  return body;
}

function parse(ref: BodyRef): Body {
  const [kind, second, third, fourth] = ref.split(':');
  switch (kind) {
    case 'piece':
      return { kind, id: Number(second) };
    case 'container': {
      const container = CONTAINER_SPOTS.findIndex(
        (spot) => spot.team === second && spot.index === Number(third),
      );
      return { kind, container, part: fourth as 'wall' | 'floor' };
    }
    case 'robot':
      return { kind, team: second as Team, part: third as 'drivetrain' | 'mechanism' };
    case 'mat':
    case 'bumper':
      return { kind: 'ground' };
    case 'perimeter':
      return { kind };
    default:
      throw new Error(`Unknown body in a contact: ${ref}`);
  }
}

const NONE: readonly number[] = [];

function addTo(lists: Map<number, number[]>, key: number, value: number): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}

/** One state of the world with its contacts sorted by what the rules ask for. */
export class StateView {
  /** Pieces on the mat or the bumper. */
  readonly onGround = new Set<number>();
  /** Pieces that touch any part of a team's robot. */
  readonly onRobot: Record<Team, Set<number>> = { blue: new Set(), red: new Set() };
  /** Pieces that touch its arm, claw or roller. */
  readonly inMechanism: Record<Team, Set<number>> = { blue: new Set(), red: new Set() };
  robotsTouch = false;
  /** Teams whose arm, claw or roller touches the other robot. */
  readonly reaching = new Set<Team>();
  readonly tick: number;

  private readonly touching = new Map<number, number[]>();
  private readonly floors = new Map<number, number[]>();
  private readonly walls = new Map<number, number[]>();

  constructor(readonly state: WorldState) {
    this.tick = state.tick;
    for (const pair of state.contacts) {
      const a = bodyOf(pair.a);
      const b = bodyOf(pair.b);
      if (a.kind === 'piece') this.note(a.id, b);
      if (b.kind === 'piece') this.note(b.id, a);
      if (a.kind === 'robot' && b.kind === 'robot' && a.team !== b.team) {
        this.robotsTouch = true;
        for (const robot of [a, b]) if (robot.part === 'mechanism') this.reaching.add(robot.team);
      }
    }
  }

  piece(id: number): PieceState {
    const direct = this.state.pieces[id];
    const piece = direct?.id === id ? direct : this.state.pieces.find((p) => p.id === id);
    if (!piece) throw new Error(`A contact names piece ${id}, which does not exist`);
    return piece;
  }

  /** Pieces that touch this piece. */
  neighbours(id: number): readonly number[] {
    return this.touching.get(id) ?? NONE;
  }

  /** Containers whose floor this piece touches. */
  floorsUnder(id: number): readonly number[] {
    return this.floors.get(id) ?? NONE;
  }

  /** Containers whose wall this piece touches. */
  wallsAt(id: number): readonly number[] {
    return this.walls.get(id) ?? NONE;
  }

  private note(id: number, other: Body): void {
    switch (other.kind) {
      case 'piece':
        addTo(this.touching, id, other.id);
        break;
      case 'container':
        addTo(other.part === 'floor' ? this.floors : this.walls, id, other.container);
        break;
      case 'robot':
        this.onRobot[other.team].add(id);
        if (other.part === 'mechanism') this.inMechanism[other.team].add(id);
        break;
      case 'ground':
        this.onGround.add(id);
        break;
      case 'perimeter':
        break;
    }
  }
}
