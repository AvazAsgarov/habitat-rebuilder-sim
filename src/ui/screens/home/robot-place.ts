/** Tells the picture where a robot can stand on the home screen: beside the menu, above its plate. */
import { placeStill } from '../../parts/still';
import type { ShownRobot, UiActions } from '../../types';

export interface RobotPlace {
  /** The part of the screen that the menu leaves free. */
  readonly room: HTMLElement;
  /** Lies over the lower part of the room. */
  readonly plate: HTMLElement;
  /** Another robot than the chosen one. */
  guest?(): ShownRobot;
}

/** Tells it whenever a place changes its size, and with every call of what it returns. */
export function followPlaces(
  places: readonly RobotPlace[],
  current: () => RobotPlace,
  actions: Pick<UiActions, 'cover'>,
): () => void {
  const measure = (): void => {
    const { room, plate, guest } = current();
    const free = room.getBoundingClientRect();
    if (free.width === 0) return;
    const { innerWidth, innerHeight } = window;
    const covered = {
      left: free.left / innerWidth,
      bottom: 1 - plate.getBoundingClientRect().top / innerHeight,
    };
    placeStill(covered);
    actions.cover(covered, guest?.() ?? null);
  };
  const watch = new ResizeObserver(measure);
  for (const { room, plate } of places) {
    watch.observe(room);
    watch.observe(plate);
  }
  return measure;
}
