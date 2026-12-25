/**
 * Where everything lies on the map of the path, in percent of its width and height. The map is a
 * mat seen from the drivers' side: the way starts close by at the left, turns round at the end of
 * every row, and what comes last lies farthest away.
 */
export interface Place {
  readonly x: number;
  /** The foot of the tree. */
  readonly y: number;
  /** 1 in the nearest row, less behind it. */
  readonly size: number;
  /** This row is walked from right to left. */
  readonly isBack: boolean;
}

export const COLUMNS = 4;
const NEAREST_ROW = 87;
const NEAREST_GAP = 25;
/** All lines away from the player meet here, far above the picture. */
const VANISHING = -143;
/** One row farther away, as a part of the distance to the nearest row. */
const ROW_DEPTH = 0.19;

const sizeAt = (rows: number): number => 1 / (1 + rows * ROW_DEPTH);
const heightAt = (rows: number): number => VANISHING + (NEAREST_ROW - VANISHING) * sizeAt(rows);

export function placeOf(index: number): Place {
  const row = Math.floor(index / COLUMNS);
  const isBack = row % 2 === 1;
  const along = index % COLUMNS;
  const column = isBack ? COLUMNS - 1 - along : along;
  const size = sizeAt(row);
  const x = 50 + (column - (COLUMNS - 1) / 2) * NEAREST_GAP * size;
  return { x, y: heightAt(row), size, isBack };
}

/** The way from one tree to the next, as an SVG path. */
export function wayBetween(from: Place, to: Place): string {
  if (from.y === to.y) return `M${from.x} ${from.y}H${to.x}`;
  const bend = (from.isBack ? -0.55 : 0.55) * NEAREST_GAP;
  const [first, second] = [from.x + bend * from.size, to.x + bend * to.size];
  return `M${from.x} ${from.y}C${first} ${from.y} ${second} ${to.y} ${to.x} ${to.y}`;
}

/** The seams of the mat, two tiles from tree to tree. */
export function seams(): string {
  const across = Array.from({ length: 9 }, (_, i) => `M0 ${heightAt(i / 2 - 0.5)}H100`);
  const away = Array.from({ length: 17 }, (_, i) => {
    const slope = ((i - 8) * NEAREST_GAP) / 2 / (NEAREST_ROW - VANISHING);
    return `M${50 + slope * -VANISHING} 0L${50 + slope * (100 - VANISHING)} 100`;
  });
  return [...across, ...away].join('');
}
