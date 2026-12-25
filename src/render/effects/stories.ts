/**
 * Keeps what is on screen readable. One place on the field tells one story: when a tree falls right
 * after it was finished, its plus ends at once, and all that the fall costs adds up in one number.
 */
import { weightOf, type Effect, type EffectKind } from './plan';

export interface Story extends Effect {
  /** Seconds since it began. 0 means that nobody has seen it yet. */
  readonly age: number;
  /** Its age when it ends, and when its number last changed. */
  readonly end: number;
  readonly changed: number;
}

/** More than this at once cannot be read, and would cover the field. */
export const MOST_SHOWN = 4;
/** Seconds from the beginning to the end. */
export const LASTS: Record<EffectKind, number> = {
  gain: 0.9,
  tree: 1,
  undone: 0.9,
  loss: 1,
  penalty: 1,
};
/** Seconds that a number stays after it has changed. */
export const AGAIN = 0.75;
/** Seconds that the player's own news waits for a free place. Later it would be old. */
const PATIENCE = 1.2;
/** Metres. The two trees of a container are one place, the next container is another. */
const NEAR = 0.22;

type Writable<T> = { -readonly [K in keyof T]: T[K] };
interface Entry extends Writable<Story> {
  waited: number;
}

export class Stories {
  private shown: Entry[] = [];
  private waiting: Entry[] = [];

  /** The older ones first. */
  get running(): readonly Story[] {
    return this.shown;
  }

  get isEmpty(): boolean {
    return this.shown.length === 0 && this.waiting.length === 0;
  }

  /** Everything that happened at the same time. */
  add(effects: readonly Effect[]): void {
    // Losses first: when a tree falls, the block that is left over does not make up for it.
    for (const effect of [...effects].sort((a, b) => a.points - b.points)) this.tell(effect);
    this.fill();
  }

  update(seconds: number): void {
    if (this.isEmpty) return;
    for (const story of this.shown) story.age += seconds;
    for (const story of this.waiting) story.waited += seconds;
    this.shown = this.shown.filter(({ age, end }) => age < end);
    this.waiting = this.waiting.filter(({ waited }) => waited <= PATIENCE);
    this.fill();
  }

  clear(): void {
    this.shown = [];
    this.waiting = [];
  }

  private tell(effect: Effect): void {
    const old = [...this.shown, ...this.waiting].find((story) => isSameStory(story, effect));
    if (old && goesOn(old, effect)) {
      const points = old.points + effect.points;
      if (points === 0) return this.remove(old);
      old.kind = kindOf([old, effect], points);
      old.points = points;
      old.changed = old.age;
      old.end = Math.max(old.end, old.age + AGAIN);
      return;
    }
    if (old) this.remove(old);
    this.waiting.push({ ...effect, age: 0, end: LASTS[effect.kind], changed: 0, waited: 0 });
  }

  private remove(story: Entry): void {
    this.shown = this.shown.filter((other) => other !== story);
    this.waiting = this.waiting.filter((other) => other !== story);
  }

  /** Shows what waits, the most important first. It may push out something that matters less. */
  private fill(): void {
    this.waiting.sort((a, b) => weightOf(b) - weightOf(a));
    while (this.waiting.length > 0) {
      if (this.shown.length === MOST_SHOWN) {
        const least = this.shown.reduce((a, b) => (weightOf(b) < weightOf(a) ? b : a));
        if (weightOf(least) >= weightOf(this.waiting[0]!)) break;
        this.remove(least);
      }
      this.shown.push(this.waiting.shift()!);
    }
    this.waiting = this.waiting.filter(({ own }) => own);
  }
}

/** A card is a story of its own, and so is a loss that is gone while points are won beside it. */
function isSameStory(one: Effect, other: Effect): boolean {
  const kinds = [one.kind, other.kind];
  if (one.team !== other.team) return false;
  if (kinds.includes('penalty') && one.kind !== other.kind) return false;
  if (kinds.includes('undone') && (kinds.includes('gain') || kinds.includes('tree'))) return false;
  return Math.hypot(one.at[0] - other.at[0], one.at[2] - other.at[2]) < NEAR;
}

/** The kind of what weighs more. A finished tree stays one, whatever is added to it. */
function kindOf(effects: readonly Effect[], sum: number): EffectKind {
  const winners = effects.filter(({ points }) => Math.sign(points) === Math.sign(sum));
  return (winners.find(({ kind }) => kind === 'tree') ?? winners[0]!).kind;
}

/** True when the number of the old story changes, false when a new one takes its place. */
function goesOn(old: Story, { kind, points }: Effect): boolean {
  if (Math.sign(points) === Math.sign(old.points)) return kind !== 'tree' || old.kind === 'tree';
  const isSmaller = Math.abs(points) < Math.abs(old.points);
  if (old.points < 0 && isSmaller) return true;
  // Both at the same time: only what is left of them is news.
  return old.age === 0 && kind !== 'undone' && old.kind !== 'undone';
}
