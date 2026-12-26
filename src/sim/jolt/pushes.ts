/**
 * Reads how hard bodies pushed each other in the last step. The engine does not tell it, but writes
 * it into every saved state, because the next step starts from these numbers. So this asks for a saved
 * state of a few contacts only. The order of the numbers belongs to jolt-physics 1.1.2; the test
 * next to this file fails when another version changes it.
 */
import type Jolt from 'jolt-physics/wasm';
import { add, fromAxisAngle, length, rotate, scale, type Vec3 } from '../../shared/math';
import type { SimBody } from './body';
import type { Engine } from './engine';

export interface Push {
  /** Always the body that was built first. */
  readonly first: SimBody;
  readonly second: SimBody;
  /** World direction in which the second body is pushed. */
  readonly direction: Vec3;
  /** Force times the length of the step, in N.s. */
  readonly impulse: number;
  /** The middle of the push on the first body, as seen from that body's centre of mass. */
  readonly at: Vec3;
}

/** How many numbers the engine writes for each part of a contact. */
const PAIR = { ids: 2, turn: 6 } as const;
const SURFACE = { ids: 4, points: 1, normal: 3, friction: 3 } as const;
const POINT = { places: 6, impulse: 1 } as const;
/** The first number says which parts of the state follow. */
const HEADER = 1;
/** Room for more contacts than two robots ever have with foam. */
const ROOM = 16384;

export class PushReader {
  private readonly recorder: Jolt.StateRecorderJS;
  private readonly filter: Jolt.StateRecorderFilterJS;
  private readonly byId = new Map<number, SimBody>();
  private readonly whole = new Uint32Array(ROOM);
  private readonly real = new Float32Array(this.whole.buffer);
  private written = 0;
  private isWanted: (first: SimBody, second: SimBody) => boolean = () => false;

  constructor(private readonly engine: Engine) {
    const { jolt } = engine;
    for (const body of engine.bodies) {
      this.byId.set(body.native.GetID().GetIndexAndSequenceNumber(), body);
    }
    this.recorder = new jolt.StateRecorderJS();
    this.recorder.WriteBytes = (at, bytes) => this.write(at, bytes);
    this.filter = new jolt.StateRecorderFilterJS();
    this.filter.ShouldSaveContact = (a, b) => this.isWanted(this.bodyAt(a), this.bodyAt(b));
  }

  /** Call it right after a step of `dt` seconds. */
  read(isWanted: (first: SimBody, second: SimBody) => boolean, dt: number): Push[] {
    const { jolt, system } = this.engine;
    this.isWanted = isWanted;
    this.written = 0;
    system.SaveState(this.recorder, jolt.EStateRecorderState_Contacts, this.filter);
    return this.pushes(dt);
  }

  dispose(): void {
    this.engine.jolt.destroy(this.recorder);
    this.engine.jolt.destroy(this.filter);
  }

  private bodyAt(pointer: number): SimBody {
    return this.byId.get(this.engine.jolt.HEAPU32[pointer >> 2]!)!;
  }

  private write(at: number, bytes: number): void {
    const { HEAPU8, HEAPU16, HEAPU32 } = this.engine.jolt;
    if (bytes === 1) this.whole[this.written++] = HEAPU8[at]!;
    else if (bytes === 2) this.whole[this.written++] = HEAPU16[at >> 1]!;
    else for (let i = 0; i < bytes; i += 4) this.whole[this.written++] = HEAPU32[(at + i) >> 2]!;
  }

  private pushes(dt: number): Push[] {
    const { whole, real } = this;
    const pushes: Push[] = [];
    let at = HEADER;
    const pairs = whole[at++]!;
    for (let pair = 0; pair < pairs; pair++) {
      const first = this.byId.get(whole[at]!)!;
      const second = this.byId.get(whole[at + 1]!)!;
      at += PAIR.ids + PAIR.turn;
      const surfaces = whole[at++]!;
      for (let surface = 0; surface < surfaces; surface++) {
        at += SURFACE.ids;
        const points = whole[at]!;
        at += SURFACE.points;
        // Kept as seen from the second body.
        const normal: Vec3 = [real[at]!, real[at + 1]!, real[at + 2]!];
        at += SURFACE.normal + SURFACE.friction;
        let impulse = 0;
        let sum: Vec3 = [0, 0, 0];
        for (let point = 0; point < points; point++) {
          const push = real[at + POINT.places]!;
          impulse += push;
          sum = add(sum, scale([real[at]!, real[at + 1]!, real[at + 2]!], push));
          at += POINT.places + POINT.impulse;
        }
        const middle = impulse > 0 ? scale(sum, 1 / impulse) : sum;
        const direction = asItWas(second, normal, dt);
        pushes.push({ first, second, direction, impulse, at: middle });
      }
    }
    return pushes;
  }
}

/** World direction of what a body carried along at the start of the step; a wheel has turned since. */
function asItWas({ rotation, spin }: SimBody, direction: Vec3, dt: number): Vec3 {
  const now = rotate(rotation, direction);
  const speed = length(spin);
  if (speed === 0) return now;
  return rotate(fromAxisAngle(scale(spin, 1 / speed), -speed * dt), now);
}
