/** Listens to the pieces: a piece that suddenly moves differently has met something. */
import type { Vec3 } from '../../shared/math';
import { STRIDE } from '../../sim/frame';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE } from '../../spec/field';
import { pieceHeight, pieceRadius, type PieceKind } from '../../spec/pieces';
import type { Blow } from './robot-ears';
import { directionOf } from './places';

/** m/s2. A piece that falls freely gets this much faster, and that is no blow. */
const GRAVITY = 9.81;
/** Metres in one picture that are no movement: a piece that was put back into the field. */
const JUMP = 0.2;
/** m/s that a piece loses or gains at once. A slower touch of foam makes no sound at all. */
const PAT = 0.3;
/** Seconds without a second pat of the same piece. */
const REST = 0.08;
/** So many at once are enough: the loudest ones. */
const MOST = 3;
/** Metres. Closer to a floor than this, the piece has met it. */
const NEAR = 0.012;
/** Pieces in a hand move with it, and nobody hears them: so far around the point between the pads. */
const HAND = { aside: 0.06, below: 0.03, above: 0.16 } as const;

const UP: Vec3 = [0, 1, 0];

export class PieceEars {
  private readonly before: Float32Array;
  private readonly speeds: Float32Array;
  private readonly rests: Float32Array;
  private known = false;

  constructor(private readonly kinds: readonly PieceKind[]) {
    this.before = new Float32Array(kinds.length * 3);
    this.speeds = new Float32Array(kinds.length * 3);
    this.rests = new Float32Array(kinds.length);
  }

  forget(): void {
    this.known = false;
    this.rests.fill(0);
  }

  /** `hands`: the point between the pads of every robot. */
  hear(values: Float32Array, dt: number, hands: readonly Vec3[]): Blow[] {
    const { before, speeds, rests, known } = this;
    const blows: Blow[] = [];
    for (let id = 0; id < this.kinds.length; id++) {
      const [from, at] = [id * STRIDE, id * 3];
      const [x, y, z] = [values[from]!, values[from + 1]!, values[from + 2]!];
      const [dx, dy, dz] = [x - before[at]!, y - before[at + 1]!, z - before[at + 2]!];
      const isNew = !known || Math.hypot(dx, dy, dz) > JUMP;
      const [vx, vy, vz] = isNew ? [0, 0, 0] : [dx / dt, dy / dt, dz / dt];
      const fell = Math.hypot(vx - speeds[at]!, vy - speeds[at + 1]!, vz - speeds[at + 2]!);
      const speed = fell - GRAVITY * dt;
      [before[at], before[at + 1], before[at + 2]] = [x, y, z];
      [speeds[at], speeds[at + 1], speeds[at + 2]] = [vx, vy, vz];
      rests[id]! -= dt;
      if (isNew || speed < PAT || rests[id]! > 0) continue;
      if (hands.some((hand) => isIn(hand, x, y, z))) continue;
      rests[id] = REST;
      blows.push({ name: this.floorUnder(values, id), speed, x });
    }
    this.known = true;
    return blows.sort((one, other) => other.speed - one.speed).slice(0, MOST);
  }

  /** What the piece has met, from where it is. */
  private floorUnder(values: Float32Array, id: number): Blow['name'] {
    const kind = this.kinds[id]!;
    const from = id * STRIDE;
    const [x, y, z] = [values[from]!, values[from + 1]!, values[from + 2]!];
    const upright = Math.abs(directionOf(values, id, UP)[1]);
    const lying = Math.sqrt(Math.max(0, 1 - upright * upright));
    const lowest = y - (upright * pieceHeight(kind)) / 2 - lying * pieceRadius(kind);
    const box = CONTAINER_SPOTS.some(
      ({ position }) =>
        Math.abs(x - position[0]) < CONTAINER.topLength / 2 + pieceRadius(kind) &&
        Math.abs(z - position[2]) < CONTAINER.topWidth / 2 + pieceRadius(kind),
    );
    // On top of another piece it does not touch the plastic.
    if (box && lowest < CONTAINER.height) return lowest < 2 * NEAR ? 'foam-box' : 'foam-foam';
    const isAtWall = Math.max(Math.abs(x), Math.abs(z)) > FIELD_SIZE / 2 - pieceHeight(kind);
    if (isAtWall && lowest > NEAR) return 'foam-box';
    const floor = Math.abs(z - BUMPER.centerZ) < BUMPER.width / 2 ? BUMPER.height : 0;
    return lowest < floor + NEAR ? 'foam-mat' : 'foam-foam';
  }
}

const isIn = (hand: Vec3, x: number, y: number, z: number): boolean =>
  Math.hypot(x - hand[0], z - hand[2]) < HAND.aside &&
  y > hand[1] - HAND.below &&
  y < hand[1] + HAND.above;
