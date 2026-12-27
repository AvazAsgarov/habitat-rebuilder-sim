import { expect, test } from 'vitest';
import type { AssistLevel } from '../../control/types';
import type { RobotStatus } from '../../modes/types';
import { getRobot } from '../../robots';
import type { PieceKind } from '../../spec/pieces';
import { SLIP_SECONDS, SlipWatch } from './slips';
import { robotStatus } from './testing';

const STEP = 0.05;
/** Among the pieces, below the top of a flat block. */
const LOW = 0.015;
const HIGH = 0.3;

interface Start {
  readonly robotId?: string;
  readonly level?: AssistLevel;
  readonly takes?: PieceKind | null;
}

/** A hand, and what is said about it from its first moment on, without repeats. */
function hand({ robotId = 'class-bot-plus', level = 'easy', takes = 'block' }: Start = {}) {
  const slips = new SlipWatch(getRobot(robotId), level);
  let wants = takes;
  const said: string[] = [];
  let ticks = 0;
  /** It stays like this for so many seconds. */
  const stays = (seconds: number, height: number, change: Partial<RobotStatus> = {}): void => {
    for (const end = ticks + Math.round(seconds / STEP); ticks < end; ticks++) {
      const status = robotStatus({ toolPoint: [-1, height, 0.9], ...change });
      const line = slips.see(status, wants ?? undefined, ticks * STEP);
      const text = line ? [line.text, ...line.keys].join(' ') : '';
      if (text !== (said.at(-1) ?? '')) said.push(text);
    }
  };
  return { said, stays, wantsNow: (kind: PieceKind) => (wants = kind) };
}

const AROUND_NOTHING = { gripClosed: true, isHandShut: true };
const AROUND_PIECE = { gripClosed: true, carrying: 1 };
const RING = 'Missed. Put the ring on the block.';
const FELL_OUT = 'It fell out of the hand.';

test('a hand that closes beside a piece has missed, for as long as it takes to read that', () => {
  const { said, stays } = hand();
  stays(0.5, LOW);
  stays(0.2, LOW, AROUND_NOTHING);
  expect(said).toEqual([]);
  stays(SLIP_SECONDS, LOW, AROUND_NOTHING);
  expect(said).toEqual([RING]);
  // Said once, however long it stays closed.
  stays(5, LOW, AROUND_NOTHING);
  expect(said).toEqual([RING, '']);
});

test.each([
  [{ robotId: 'roller-tube' }, LOW, 'Missed. Put the ring around the block.'],
  [{ takes: 'cone' }, LOW, 'Missed. Put the ring on the cone.'],
  [{ level: 'hard' }, LOW, 'Missed. The hand must be right above the block.'],
  [{}, HIGH, 'Too high. Go down before you close the hand.'],
  // At this height the hand is beside a cone, but above a block.
  [{ takes: 'cone' }, 0.1, 'Missed. Put the ring on the cone.'],
  [{ takes: 'block' }, 0.1, 'Too high. Go down before you close the hand.'],
] as const)('%o at %f m: %s', (start, height, words) => {
  const { said, stays } = hand(start);
  stays(0.5, height);
  stays(1, height, AROUND_NOTHING);
  expect(said).toEqual([words]);
});

test('open again on the floor, it goes up before it tries again', () => {
  const { said, stays } = hand();
  stays(0.5, LOW);
  stays(3, LOW, AROUND_NOTHING);
  stays(1, LOW);
  stays(1, HIGH);
  // Down once more, now without a slip.
  stays(1, LOW);
  expect(said).toEqual([RING, '', 'Lift the hand: 3', '']);
});

test('a piece that was in the hand has fallen out of it, also when it was closed high up', () => {
  const { said, stays } = hand();
  stays(2, LOW, AROUND_PIECE);
  stays(1, HIGH, AROUND_PIECE);
  stays(1, HIGH, AROUND_NOTHING);
  expect(said).toEqual([FELL_OUT]);
});

test('a piece that only rattles has not fallen out', () => {
  const { said, stays } = hand();
  stays(1, LOW, AROUND_PIECE);
  for (let i = 0; i < 10; i++) {
    stays(0.2, HIGH, AROUND_NOTHING);
    stays(0.1, HIGH, AROUND_PIECE);
  }
  expect(said).toEqual([]);
});

test('nobody hears of a slip who has put the piece down, or closes the hand to take nothing', () => {
  const putDown = hand();
  putDown.stays(1, HIGH, AROUND_PIECE);
  putDown.stays(3, HIGH);
  expect(putDown.said).toEqual([]);
  const nothingToTake = hand({ takes: null });
  nothingToTake.stays(1, HIGH);
  nothingToTake.stays(3, HIGH, AROUND_NOTHING);
  expect(nothingToTake.said).toEqual([]);
});

test('it speaks of the piece that the hand went for, and not of the next one in the tree', () => {
  const { said, stays, wantsNow } = hand({ takes: 'cone' });
  stays(1, LOW);
  wantsNow('block');
  stays(1, LOW, AROUND_NOTHING);
  expect(said).toEqual(['Missed. Put the ring on the cone.']);
});

test('the next try that holds ends the words about the last one', () => {
  const { said, stays } = hand();
  stays(0.5, LOW);
  stays(1, LOW, AROUND_NOTHING);
  stays(1, LOW, AROUND_PIECE);
  expect(said).toEqual([RING, '']);
});
