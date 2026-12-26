/**
 * Many keyboards lose a key when several are down, and nobody can tell from the outside which one.
 * So two people try it before their first match: both hold what a match needs at the same time, and
 * whatever does not arrive is lost. It knows no clock and no page.
 */
import { crewKeys, KEY_SETS, SIDES, type KeySet, type KeySetId, type Side } from './key-sets';
import type { Action } from './types';

/** What everybody holds in one step. `pose:carry` is a key only for those who have such keys. */
interface Task {
  readonly wheels: readonly Action[];
  readonly hand: readonly Action[];
}

/**
 * A slow curve is the most that one hand does at a time, and both people grip in the middle of it.
 * With a piece in the claw they back out and lift it.
 */
const FRIENDS: readonly Task[] = [
  { wheels: ['forward', 'left', 'slow'], hand: ['grip'] },
  { wheels: ['back', 'right', 'slow'], hand: ['grip'] },
  { wheels: ['back'], hand: ['pose:carry'] },
];
/** The operator has a hand free for the small corrections. */
const CREW: readonly Task[] = [
  { wheels: ['forward', 'left', 'slow'], hand: ['arm-down', 'grip'] },
  { wheels: ['back', 'right', 'slow'], hand: ['arm-up', 'grip'] },
  { wheels: ['back'], hand: ['pose:carry'] },
];

type Hold = Readonly<Record<Side, readonly string[]>>;

export interface CheckState {
  /** Steps that are done. */
  readonly step: number;
  readonly steps: number;
  /** The keys that both hold now, all at once. Empty when it is done. */
  readonly hold: Hold;
  /** Every key that is down now, as far as the keyboard tells. */
  readonly down: readonly string[];
  /** Keys of this set that stayed away when the two gave up. */
  readonly lost: readonly string[];
  readonly isDone: boolean;
}

/** These keys never arrived all together. */
interface Loss {
  readonly together: readonly string[];
  readonly lost: readonly string[];
}

const NOTHING: Hold = { left: [], right: [] };

export class KeyCheck {
  private step = 0;
  private readonly down = new Set<string>();
  /** The most keys of this step that arrived at the same time. */
  private arrived: readonly string[] = [];
  private readonly losses = new Map<KeySetId, Loss>();
  /** Every step worked with these. */
  private readonly passed = new Set<KeySetId>();

  /**
   * `crewDriver`: the two share a robot, and this one has the wheels. `byHand`: those who play on
   * Hard, where no key for a ready position works.
   */
  constructor(
    private set: KeySet,
    private readonly crewDriver?: Side,
    private readonly byHand: readonly Side[] = [],
  ) {}

  /** Tries another set, or the same one again. What the others lost is not forgotten. */
  take(set: KeySet): void {
    this.set = set;
    this.step = 0;
    this.arrived = [];
    this.losses.delete(set.id);
    this.passed.delete(set.id);
  }

  press(code: string): void {
    this.down.add(code);
    this.look();
  }

  release(code: string): void {
    this.down.delete(code);
  }

  /** The window lost its focus, and nobody hears any more which key goes up. */
  letGo(): void {
    this.down.clear();
  }

  get state(): CheckState {
    const steps = this.tasks;
    return {
      step: this.step,
      steps: steps.length,
      hold: steps[this.step] ?? NOTHING,
      down: [...this.down],
      lost: this.losses.get(this.set.id)?.lost ?? [],
      isDone: this.step === steps.length,
    };
  }

  /**
   * The two have held everything, and some keys stayed dark. They may have let go since, because
   * somebody needs a hand to say so. Returns a set that might do better, or null when none is left.
   */
  giveUp(): KeySet | null {
    const { left, right } = this.state.hold;
    const together = [...left, ...right];
    const lost = together.filter((code) => !this.arrived.includes(code));
    if (lost.length > 0) this.losses.set(this.set.id, { together, lost });
    return KEY_SETS.find((set) => this.isWorthATry(set)) ?? null;
  }

  /** Of the sets tried so far, the one that lost the fewest keys. */
  get best(): KeySet {
    const lostBy = ({ id }: KeySet): number =>
      this.passed.has(id) ? 0 : (this.losses.get(id)?.lost.length ?? Infinity);
    return KEY_SETS.reduce((best, set) => (lostBy(set) < lostBy(best) ? set : best), this.set);
  }

  private get tasks(): readonly Hold[] {
    return this.tasksOf(this.set);
  }

  private look(): void {
    const { hold, isDone } = this.state;
    if (isDone) return;
    const wanted = SIDES.flatMap((side) => hold[side]);
    const now = wanted.filter((code) => this.down.has(code));
    if (now.length > this.arrived.length) this.arrived = now;
    if (now.length < wanted.length) return;
    this.step += 1;
    this.arrived = [];
    if (this.state.isDone) this.passed.add(this.set.id);
    // The next step may ask for keys that are down already.
    this.look();
  }

  /** Not tried yet, and it asks nowhere for keys that did not arrive together. */
  private isWorthATry(set: KeySet): boolean {
    if (set === this.set || this.losses.has(set.id)) return false;
    const wanted = this.tasksOf(set).map(({ left, right }) => [...left, ...right]);
    return [...this.losses.values()].every(
      ({ together }) => !wanted.some((codes) => together.every((code) => codes.includes(code))),
    );
  }

  private tasksOf(set: KeySet): Hold[] {
    const { crewDriver, byHand } = this;
    const keys = crewDriver ? crewKeys(set, crewDriver) : set.keys;
    const codes = (side: Side, { wheels, hand }: Task): string[] => {
      const drives = !crewDriver || side === crewDriver ? wheels : [];
      const grips = !crewDriver || side !== crewDriver ? hand : [];
      const onLevel = (action: Action): Action =>
        action === 'pose:carry' && byHand.includes(side) ? 'arm-up' : action;
      return codesFor(keys[side], [...drives, ...grips].map(onLevel));
    };
    return (crewDriver ? CREW : FRIENDS).map((task) => ({
      left: codes('left', task),
      right: codes('right', task),
    }));
  }
}

/** The first key for each of these actions: that is the usual one. */
const codesFor = (keys: KeySet['keys'][Side], actions: readonly Action[]): string[] =>
  actions.map((action) => Object.keys(keys).find((code) => keys[code] === action)!);
