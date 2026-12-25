/** Counts how hard a robot is hit and decides what breaks. Knows nothing about the engine. */
import { add, type Vec3 } from '../../shared/math';
import { HIT } from '../../spec/strength';
import type { Breakable, Chain, Damage } from '../types';

/** What pushed on a robot from outside in one step, by how much it changes the robot's speed. */
export interface Push {
  /** m/s in the frame of the robot: x forward, y up, z to its right. */
  readonly drivetrain: Vec3;
  readonly mechanism: Vec3;
  /** How much faster the sides of the robot move by turning, m/s; positive turns it to the left. */
  readonly turn: number;
}

export const NO_PUSH: Push = { drivetrain: [0, 0, 0], mechanism: [0, 0, 0], turn: 0 };

export interface HitState {
  /** The pushes of the last steps, the newest one last. */
  readonly recent: readonly Push[];
  /** Steps until the next push counts as a new hit. */
  readonly rest: number;
  /** The present hit has cost a chain. One hit takes one at most: the robot turns away from it. */
  readonly tookChain: boolean;
  readonly hardHits: number;
  readonly broken: readonly Breakable[];
  readonly worn: readonly Breakable[];
  /** Steps since the last hard hit began. */
  readonly since: number | null;
}

export class HitCounter {
  private state: HitState = {
    recent: [],
    rest: 0,
    tookChain: false,
    hardHits: 0,
    broken: [],
    worn: [],
    since: null,
  };

  /** `rate`: steps per second. */
  constructor(private readonly rate: number) {}

  step(push: Push): void {
    const { state, rate } = this;
    const recent = [...state.recent, push].slice(-Math.round(HIT.window * rate));
    const sum = recent.reduce(addPushes);
    const [x, , z] = sum.drivetrain;
    const base = Math.hypot(x, z);
    const hand = Math.hypot(...sum.mechanism);
    const isHard = base > HIT.drivetrain.hard || hand > HIT.mechanism.hard;
    const isNew = isHard && state.rest === 0;
    const tookChain = state.tookChain && !isNew;
    const breaks: Breakable[] = [];
    if (base > HIT.drivetrain.harm && !tookChain) breaks.push(chainAt(sum));
    if (hand > HIT.mechanism.harm) breaks.push('hand');
    const fresh = breaks.filter((part) => !state.broken.includes(part));
    this.state = {
      recent,
      tookChain: tookChain || base > HIT.drivetrain.harm,
      rest: isHard ? Math.round(HIT.rest * rate) : Math.max(0, state.rest - 1),
      hardHits: state.hardHits + (isNew ? 1 : 0),
      broken: fresh.length > 0 ? [...state.broken, ...fresh] : state.broken,
      worn: fresh.length > 0 ? [...state.worn, ...fresh] : state.worn,
      since: isNew ? 0 : state.since === null ? null : state.since + 1,
    };
  }

  /** While hands are on the robot nothing counts. */
  pause(): void {
    const { since } = this.state;
    this.state = { ...this.state, recent: [], since: since === null ? null : since + 1 };
  }

  repair(): void {
    this.state = { ...this.state, recent: [], rest: 0, broken: [] };
  }

  get broken(): readonly Breakable[] {
    return this.state.broken;
  }

  get damage(): Damage {
    const { hardHits, broken, worn, since } = this.state;
    return { hardHits, broken, worn, hitAgo: since === null ? null : since / this.rate };
  }

  /** Every step makes a new state, so this one stays as it is. */
  save(): HitState {
    return this.state;
  }

  load(saved: HitState): void {
    this.state = saved;
  }
}

export const addPushes = (a: Push, b: Push): Push => ({
  drivetrain: add(a.drivetrain, b.drivetrain),
  mechanism: add(a.mechanism, b.mechanism),
  turn: a.turn + b.turn,
});

/**
 * The chain next to the place where the blow landed. The push points away from that place; when it
 * does not go through the middle of the robot it also turns it, and the turn tells how far beside.
 */
function chainAt({ drivetrain: [x, , z], turn }: Push): Chain {
  const speed = Math.hypot(x, z);
  const ahead = -x * speed - z * turn;
  const right = -z * speed + x * turn;
  return `${right > 0 ? 'right' : 'left'}-${ahead > 0 ? 'front' : 'rear'}-chain`;
}
