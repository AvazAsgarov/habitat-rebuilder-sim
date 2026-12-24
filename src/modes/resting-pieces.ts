/** Notices when a piece has come to rest in a new place. */
import { length, sub, type Vec3 } from '../shared/math';
import type { WorldState } from '../sim/types';

/** Slower than this lies still, in m/s. */
const STILL = 0.01;
/** A piece that has moved less than this, in metres, is still in the same place. */
const SAME_PLACE = 0.0005;
/** A rocking cone stands still for an instant as well, so rest has to last. Seconds. */
const LASTS = { free: 0.25, touched: 2 } as const;

/** `touched`: the robot is at the piece, so that it may still move it. */
export type Hold = 'held' | 'touched' | 'free';

interface Track {
  /** Where it has not moved from since that time. */
  position: Vec3;
  since: number;
  rests: boolean;
  /** Where it last came to rest. A hand that takes it makes every place new. */
  place: Vec3 | null;
}

export class RestingPieces {
  private readonly tracks = new Map<number, Track>();

  /**
   * Shows the state after every step. Returns the pieces that have just come to rest in a new place.
   * At the first call every piece rests already.
   */
  update({ pieces, time }: WorldState, holdOn: (id: number) => Hold): number[] {
    const arrived: number[] = [];
    for (const { id, position, speed } of pieces) {
      const track = this.tracks.get(id);
      if (!track) {
        this.tracks.set(id, { position, since: time, rests: true, place: position });
        continue;
      }
      const hold = holdOn(id);
      if (hold === 'held' || speed > STILL || isElsewhere(position, track.position)) {
        Object.assign(track, { position, since: time, rests: false });
      }
      if (hold === 'held') {
        track.place = null;
        continue;
      }
      if (track.rests || time - track.since < LASTS[hold]) continue;
      track.rests = true;
      if (track.place && !isElsewhere(position, track.place)) continue;
      track.place = position;
      arrived.push(id);
    }
    return arrived;
  }

  /** This piece rests at the moment. */
  has(id: number): boolean {
    return this.tracks.get(id)?.rests ?? false;
  }
}

const isElsewhere = (position: Vec3, place: Vec3): boolean =>
  length(sub(position, place)) > SAME_PLACE;
