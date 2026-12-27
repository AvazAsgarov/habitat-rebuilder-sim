/**
 * The first three steps of the learning path in real matches: what does the display say at each
 * moment? Nothing here is made up but where the pieces stand at the start.
 */
import { describe, expect, test } from 'vitest';
import { KEYS } from '../control';
import type { Action, AssistLevel, PlayerInput } from '../control/types';
import { getMode, Session } from '../modes';
import { onFloor, type Place } from '../modes/last-seconds/field';
import { setUp, type Scene } from '../modes/last-seconds/scene';
import { stacked } from '../modes/start-holding';
import { Newcomer, type Mistake } from '../modes/testing/newcomer';
import { drillOptions } from '../modes/testing/play-drill';
import { watchedWorld } from '../modes/testing/watched-world';
import type { SessionOptions } from '../modes/types';
import { SKILLS } from '../progress';
import { getRobot } from '../robots';
import type { ReadyPose } from '../robots/types';
import { createWorld } from '../sim';
import type { WorldSetup, WorldState } from '../sim/types';
import type { PieceKind } from '../spec/pieces';
import { createGuide, GOAL_SECONDS } from '../ui/logic/guide';
import { ALONE, nameOf } from '../ui/logic/key-names';
import { PathWatch } from './path-watch';

const [CROSS, BLOCK, TREE] = SKILLS.map(({ id }) => id) as [string, string, string];
const [CLASS, LIFTER, TUBE] = ['class-bot-plus', 'tree-lifter', 'roller-tube'] as const;
const actionOf = new Map(Object.entries(KEYS).map(([code, action]) => [nameOf(code), action]));

interface Reader {
  /** The line that stands above the keys, in every picture. */
  read(text: string, keys: readonly string[]): void;
  /** The keys for the next step. */
  next(state: WorldState): PlayerInput;
}

/** Every line that came up, one after the other, with its keys. A step that is done is a line, too. */
async function play(
  options: SessionOptions,
  {
    from,
    reader,
    seconds,
    setup,
  }: {
    readonly from: string;
    readonly reader: Reader;
    readonly seconds: number;
    readonly setup?: WorldSetup;
  },
): Promise<readonly string[]> {
  const { makeWorld, look } = watchedWorld((official) => createWorld(setup ?? official));
  const session = await Session.create(options, makeWorld);
  const first = SKILLS.findIndex(({ id }) => id === from);
  const step = SKILLS[first]!;
  const steps = SKILLS.slice(0, first).map(({ id }) => id);
  const known = { results: [], runs: [], steps };
  const path = new PathWatch(getMode(options.modeId), known, step);
  const robot = getRobot(options.robotId);
  const guide = createGuide({ robot, level: options.level, step, isCrew: false });
  const lines: string[] = [];
  const add = (line: string): void => {
    if (lines.at(-1) !== line) lines.push(line);
  };
  try {
    for (let i = 0; session.elapsed < seconds && !steps.includes(TREE); i++) {
      // 30 pictures a second.
      if (i % 4 === 0) {
        const { status } = session.update();
        const now = status.elapsed * 1000;
        const { shown } = guide.lines(status, { pace: options.pace!, signs: ALONE }, now);
        add([shown.text, ...shown.keys].join(' '));
        reader.read(shown.text, shown.keys);
        for (const { id } of path.see(status)) {
          steps.push(id);
          add(`${id} is done`);
          guide.reachStep(path.next(known), status, now);
        }
      }
      session.setInput(reader.next(look()));
      session.step();
    }
    return lines;
  } finally {
    session.dispose();
  }
}

/** It stands there only for a moment, or not at all, when somebody is quick with the next key. */
const UP = 'Lift the hand: 3';

/** Crosses the bumper empty, misses the first piece and loses the next one, each of them once. */
const CLUMSY: readonly Mistake[] = ['crosses empty', 'misses', 'loses it'];

/** All three steps in one match. */
type Match = Pick<SessionOptions, 'robotId' | 'seed'> & Partial<SessionOptions>;
function playAll(match: Match): Promise<readonly string[]> {
  const options = drillOptions({ ...match, modeId: 'free-practice' });
  const newcomer = new Newcomer(options, CLUMSY);
  const reader: Reader = {
    read: (text, keys) => {
      newcomer.said = { text, keys: keys.map((key) => actionOf.get(key)!) };
    },
    next: (state) => newcomer.next(state),
  };
  return play(options, { from: CROSS, reader, seconds: 170 });
}

describe('a clumsy player who does nothing but what the line says gets to the first tree', () => {
  test.each([
    [
      CLASS,
      { place: 'on', again: 'Open the hand, lift it and try again: Space 3', waits: [] },
      [
        'Go back for a second block: 1 Space 3',
        'Drive to a second block and take it: 1 Space 3',
        'Drive straight over the yellow bumper.',
        'Set it on the block in the container: 5 Space 3',
        'Go back for a cone: 2 Space 3',
        'Drive to a cone and take it: 2 Space 3',
        'Drive straight over the yellow bumper.',
        'Set it on top of the two blocks: 6 Space 3',
      ],
    ],
    [
      LIFTER,
      { place: 'on', again: 'Open the hand, lift it and try again: Space 3', waits: [] },
      [
        'Go back for a cone: 2 Space 3',
        'Drive to a cone and take it: 2 Space 3',
        'Set it on a block, then take both: 6 Space 1 Space 3',
        'Take both pieces together: 1 Space 3',
        'Drive straight over the yellow bumper.',
        'Set both on the block in the container: 5 Space 3',
      ],
    ],
    [
      TUBE,
      // A rubber band moves its hand, and that takes a while: when it is shut, it is up again.
      {
        place: 'around',
        again: 'Open the hand and try again: Space',
        waits: ['Wait. The hand opens.'],
      },
      [
        'Go back for a cone: 2 Space 3',
        'Drive to a cone and take it: 2 Space 3',
        'Press down over a block: 1 3',
        'Drive straight over the yellow bumper.',
        'Set both on the block in the container: 5 Space 3',
      ],
    ],
  ])(
    'with %s',
    async (robotId, { place, again, waits }, tree) => {
      const lines = await playAll({ robotId, seed: 1 });
      expect(lines.filter((line) => line !== UP)).toEqual([
        'Carry one piece over the yellow bumper.',
        'Drive to a flat block and take it: 1 Space 3',
        'Now with a piece. Go back for a block: 1 Space 3',
        'Drive to a flat block and take it: 1 Space 3',
        `Missed. Put the ring ${place} the block.`,
        again,
        'Drive to a flat block and take it: 1 Space 3',
        'Drive straight over the yellow bumper.',
        `${CROSS} is done`,
        'Bring one block into a blue container.',
        'Take the loose block on your side: 1 Space 3',
        'Drive to a blue container and set it in: 4 Space 3',
        ...waits,
        `${BLOCK} is done`,
        'Build a tree: two blocks and a cone on top.',
        ...tree,
        `${TREE} is done`,
      ]);
    },
    200_000,
  );

  // Faster robots lose pieces on the bumper, and those lie there in every way.
  test.each([
    [CLASS, 'normal', 3],
    [LIFTER, 'full', 4],
    [TUBE, 'full', 4],
  ] as const)(
    'with %s at the speed "%s" on field %i',
    async (robotId, pace, seed) => {
      const lines = await playAll({ robotId, pace, seed, team: seed % 2 ? 'red' : 'blue' });
      expect(lines.at(-1), lines.join('\n')).toBe(`${TREE} is done`);
    },
    200_000,
  );
});

/** A match that begins in the middle, with a robot that looks at the containers. */
interface Moment extends Partial<Pick<Scene, 'loose' | 'stacks'>> {
  readonly step: string;
  readonly robotId?: string;
  readonly level?: AssistLevel;
  readonly at?: Place;
  /** Where its open hand is. */
  readonly hand?: ReadyPose;
  /** On top of each other in the nursery, from the bottom up. */
  readonly ready?: readonly PieceKind[];
  /** A key for a line, pressed once as soon as this line is there. */
  readonly answers?: Readonly<Record<string, Action>>;
}

const NURSERY: Place = [0.6, 1.1];
/** Between the bumper and the containers. */
const HOME: Place = [1.2, -0.75];

/** What the display says once the goal has been read. */
async function moment({
  step,
  robotId = CLASS,
  level = 'easy',
  at = NURSERY,
  hand = 'carry',
  loose = [],
  stacks = [],
  ready = [],
  answers = {},
}: Moment): Promise<readonly string[]> {
  const options = drillOptions({ modeId: 'free-practice', robotId, level, seed: 1 });
  const setup = setUp({ loose, stacks, robot: { at, turned: 0 } }, options);
  const open = new Map(Object.entries(answers));
  let press: Action | undefined;
  const reader: Reader = {
    read: (text, keys) => {
      const line = [text, ...keys].join(' ');
      press = open.get(line);
      open.delete(line);
    },
    next: () => {
      const pressed = new Set(press ? [press] : []);
      press = undefined;
      return { held: pressed, pressed };
    },
  };
  const [, ...lines] = await play(options, {
    ...{ from: step, reader, seconds: GOAL_SECONDS + (open.size > 0 ? 5 : 0.5) },
    setup: {
      pieces: [...setup.pieces, ...stacked(ready, onFloor(options.team, [0.3, 0.8]))],
      robots: setup.robots.map((robot) => ({ ...robot, arm: hand })),
    },
  });
  return lines;
}

describe('a hand that has closed on nothing', () => {
  const FIRST = 'Drive to a flat block and take it';

  test('was still too high', async () => {
    const again = 'Open the hand and try again: Space';
    const answers = { [`${FIRST}: 1 Space 3`]: 'grip', [again]: 'grip' } as const;
    expect(await moment({ step: CROSS, answers })).toEqual([
      `${FIRST}: 1 Space 3`,
      'Too high. Go down before you close the hand.',
      again,
      `${FIRST}: 1 Space 3`,
    ]);
  });

  test('hears nothing of a ring on the hard level, where there is none', async () => {
    const again = 'Open the hand, lift it and try again.';
    const answers = { [`${FIRST}.`]: 'grip', [again]: 'grip' } as const;
    const hard = { level: 'hard', hand: 'pickup-block' } as const;
    expect(await moment({ step: CROSS, ...hard, answers })).toEqual([
      `${FIRST}.`,
      'Missed. The hand must be right above the block.',
      again,
      'Lift the hand.',
    ]);
  });

  test('has missed a cone, when a cone comes first', async () => {
    const first = 'Drive to a cone and take it: 2 Space 3';
    const lifter = { robotId: LIFTER, hand: 'pickup-cone' } as const;
    expect(await moment({ step: TREE, ...lifter, answers: { [first]: 'grip' } })).toEqual([
      first,
      'Missed. Put the ring on the cone.',
      'Open the hand, lift it and try again: Space 3',
    ]);
  });
});

describe('a loose piece at the containers', () => {
  const cone = { kind: 'cone', at: [0.5, -1] } as const;

  test('goes back over the bumper when nothing can be done with it, also when it has fallen', async () => {
    const line = 'A loose cone costs 50. Take it back with you';
    expect(await moment({ step: BLOCK, at: HOME, loose: [cone] })).toEqual([`${line}: 2 Space 3`]);
    const fallen = [{ ...cone, fallen: 0 }];
    expect(await moment({ step: TREE, at: HOME, loose: fallen })).toEqual([`${line}: 1 Space 3`]);
  });

  test('is let go when it has fallen over and the hand has missed it once', async () => {
    const line = 'A loose cone costs 50. Take it back with you: 1 Space 3';
    const again = 'Open the hand, lift it and try again: Space 3';
    const answers = { [line]: 'grip', [again]: 'grip', [UP]: 'pose:carry' } as const;
    const beside = { loose: [{ ...cone, fallen: 0 }], hand: 'pickup-block', answers } as const;
    expect(await moment({ step: TREE, at: HOME, ...beside })).toEqual([
      ...[line, 'Missed. Put the ring on the cone.', again, UP],
      'Go back for a flat block: 1 Space 3',
    ]);
  });

  test('is as good as a new one when the tree needs it', async () => {
    const stacks = [{ at: { container: 0, outwards: 0 }, pieces: ['block', 'block'] }] as const;
    expect(await moment({ step: TREE, at: HOME, loose: [cone], stacks })).toEqual([
      'Take the loose cone on your side: 2 Space 3',
    ]);
  });
});

test('a stack that already stands in the nursery is taken as a whole', async () => {
  const both = { step: TREE, robotId: LIFTER, ready: ['block', 'cone'] } as const;
  expect(await moment(both)).toEqual(['Take both pieces together: 1 Space 3']);
  expect(await moment({ ...both, at: HOME })).toEqual(['Go back for both pieces: 1 Space 3']);
  expect(await moment({ ...both, robotId: TUBE, ready: ['block', 'block', 'cone'] })).toEqual([
    'Take all three pieces together: 1 Space 3',
  ]);
});
