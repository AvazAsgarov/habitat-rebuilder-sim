/** Keys that are held down to walk round what the camera looks at. */
import { SPOT_KEYS } from '../control';
import type { SpotWalk } from '../render/types';

const isSpotKey = (code: string): boolean => Object.values<string>(SPOT_KEYS).includes(code);

export class SpotWalker {
  private readonly held = new Set<string>();

  constructor(private readonly walk: (walk: SpotWalk) => void) {}

  /** True when the key is one of them. */
  press(code: string): boolean {
    if (!isSpotKey(code)) return false;
    this.held.add(code);
    this.tell();
    return true;
  }

  release(code: string): void {
    if (this.held.delete(code)) this.tell();
  }

  /** Nobody can hold a key while the page has no focus. */
  letGo(): void {
    if (this.held.size === 0) return;
    this.held.clear();
    this.tell();
  }

  private tell(): void {
    const way = (more: string, less: string): number =>
      Number(this.held.has(more)) - Number(this.held.has(less));
    this.walk({
      right: way(SPOT_KEYS.right, SPOT_KEYS.left),
      up: way(SPOT_KEYS.higher, SPOT_KEYS.lower),
      nearer: way(SPOT_KEYS.nearer, SPOT_KEYS.back),
    });
  }
}
