/**
 * Rolling resistance of foam on foam. The engine has none, so a fallen cone would roll in circles
 * for the rest of the match.
 */
import { rotate } from '../../shared/math';
import type { SimBody } from './body';
import type { Engine } from './engine';

/** Loss of turning speed, rad/s2: stops a block that rolls at 0.5 m/s within about 0.5 m. */
const SLOWING = 20;
/** Only a piece on its side rolls; one that tips over or stands must not be held back. */
const SIDEWAYS = 0.5;

export function slowRolling(engine: Engine, pieces: readonly SimBody[], dt: number): void {
  for (const piece of pieces) {
    const spin = Math.hypot(...piece.spin);
    if (spin === 0 || !piece.isTouched) continue;
    if (Math.abs(rotate(piece.rotation, [0, 1, 0])[1]) > SIDEWAYS) continue;
    const kept = 1 - Math.min(1, (SLOWING * dt) / spin);
    const [x, y, z] = piece.spin;
    engine.refreshContacts(piece);
    piece.native.SetAngularVelocity(engine.vector([x * kept, y * kept, z * kept]));
    piece.readSpeeds();
  }
}
