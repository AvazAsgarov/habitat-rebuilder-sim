/** The tutorial: the menu, the way to a first tree, and the tree at the end of it. */
import { linear, move } from '../camera';
import { LESSON } from '../games';
import { LARGE_LINE } from '../looks';
import type { Take } from '../take';
import { by, walkAlong } from '../views';

export const LESSON_TAKES: Readonly<Record<string, Take>> = {
  /** What somebody sees who opens the page for the first time. */
  menu: {
    game: { show: [[0, 'class-bot-plus']] },
    from: 0,
    seconds: 3,
    exposures: 6,
    display: true,
    css: ':root { font-size: 22px }',
    camera: [],
  },
  /** The whole way to a first tree in real time, with the keys. The camera walks along. */
  'first-tree': {
    game: LESSON,
    from: 0.1,
    seconds: { rule: 'S-TREE', plus: 2.6 },
    exposures: 12,
    ring: true,
    keys: true,
    camera: walkAlong(),
  },
  /** The same with the screen of the simulator. */
  'first-screen': {
    game: LESSON,
    from: 0.1,
    seconds: { rule: 'S-TREE', plus: 2.6 },
    exposures: 12,
    ring: true,
    keys: true,
    isFirst: true,
    display: true,
    css: LARGE_LINE,
    camera: [],
  },
  /** The same tree once the robot has left: what the tutorial shows first, as the goal. */
  goal: {
    game: LESSON,
    from: { rule: 'S-TREE', plus: 3.3 },
    seconds: 2.8,
    labels: false,
    camera: (t, _, mark) =>
      move(
        by(mark, [0.35, 0.5, -0.07], [-0.02, 0.025, 0.02], {
          fov: 30,
          focus: mark.tool,
          lens: 0.004,
        }),
        by(mark, [0.29, 0.46, 0.0], [-0.02, 0.025, 0.02], {
          fov: 30,
          focus: mark.tool,
          lens: 0.004,
        }),
        ...([0, 2.8, linear] as const),
      )(t),
  },
};
