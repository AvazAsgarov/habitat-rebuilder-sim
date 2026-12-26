/**
 * What it costs to push pieces around. Inside the nursery that hardly matters. A piece that ends up
 * on the own side costs points, and a fourth one costs very many.
 */
import type { PieceState } from '../../sim/types';
import { sideAt } from '../../rules/zones';
import type { Team } from '../../spec/field';
import { pieceRadius } from '../../spec/pieces';
import type { Player, Stand } from '../autopilot/player';
import type { Box } from '../autopilot/shape';
import { lyingAround } from '../autopilot/sight';
import { looseOnes } from './pieces';
import { costOfLoose } from './plan';

/** Seconds for a piece that stays where it costs nothing. A fallen cone is of no more use. */
const PUSHED = { block: 5, cone: 9 } as const;
/** Points that a robot earns in a second, more or less. */
const PRICE = 5;

export class Shoving {
  private readonly team: Team;
  private readonly body: Box;
  /** Pieces that are loose already. */
  private readonly loose: number;
  private readonly inNursery: readonly PieceState[];

  constructor(
    player: Player,
    private readonly nextComes: number,
  ) {
    this.team = player.team;
    this.body = player.shape.body;
    this.loose = looseOnes(player).length;
    this.inNursery = lyingAround(player.state).filter(
      ({ position: [x, , z] }) => sideAt(x, z) === null,
    );
  }

  /** Seconds for the pieces that a robot pushes on a straight way. */
  costOf(pushed: ReadonlySet<PieceState>, from: Stand, end: Stand): number {
    let cost = 0;
    let more = 0;
    for (const piece of pushed) {
      const { position, kind } = piece;
      const isNew =
        sideAt(position[0], position[2]) !== this.team && this.landsLoose(piece, from, end);
      if (isNew) more += 1;
      cost += isNew ? this.costOfLoose(more) : PUSHED[kind];
    }
    return cost;
  }

  /**
   * Seconds for the pieces that the other robot takes along when it comes straight out of the nursery
   * to this team's lane.
   */
  broughtBy(start: Stand, end: Stand): number {
    const way = Math.hypot(end.x - start.x, end.z - start.z);
    if (way < 0.01) return 0;
    const [dx, dz] = [(end.x - start.x) / way, (end.z - start.z) / way];
    const { side, front } = this.body;
    let cost = 0;
    let more = 0;
    for (const { position } of this.inNursery) {
      const [px, pz] = [position[0] - start.x, position[2] - start.z];
      const along = px * dx + pz * dz;
      if (along < 0 || along > way + front || Math.abs(pz * dx - px * dz) > side) continue;
      more += 1;
      cost += this.costOfLoose(more);
    }
    return cost;
  }

  /** Seconds that it costs when so many more get loose, for the last one of them. */
  private costOfLoose(more: number): number {
    return costOfLoose(this.loose + more, this.nextComes) / PRICE;
  }

  /** The front of the robot takes a piece along to the end; the sides push it out of the way. */
  private landsLoose({ kind, position }: PieceState, from: Stand, end: Stand): boolean {
    const { front, back, side } = this.body;
    const [fx, fz] = [Math.cos(end.heading), -Math.sin(end.heading)];
    const [dx, dz] = [position[0] - end.x, position[2] - end.z];
    const [ahead, right] = [dx * fx + dz * fz, dz * fx - dx * fz];
    const isForward = (end.x - from.x) * fx + (end.z - from.z) * fz >= 0;
    const radius = pieceRadius(kind);
    const isCaught = Math.abs(right) < side && (isForward ? ahead < front : ahead > back);
    const along = isCaught ? (isForward ? front + radius : back - radius) : ahead;
    const aside = isCaught ? right : Math.sign(right) * Math.max(Math.abs(right), side + radius);
    const x = end.x + along * fx - aside * fz;
    const z = end.z + along * fz + aside * fx;
    return sideAt(x, z) === this.team;
  }
}
