import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { nextMatch, type Tournament } from '../modes/tournament';
import { endingOf, OWN } from '../modes/tournament/testing';
import { clearTournament, loadTournament, saveTournament } from '../progress';
import { TournamentDesk } from './tournament-desk';

beforeEach(() => {
  const items = new Map<string, string>();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

const openTab = (changed = (): void => {}): TournamentDesk => new TournamentDesk(changed);
/** What this tab has begun, played to its end with so many points. */
function play(tab: TournamentDesk, points: number): boolean {
  const day = tab.today(OWN);
  tab.start(OWN);
  return tab.add(endingOf(day, { points }));
}
const pointsOf = ({ rounds }: Tournament): (number | undefined)[] =>
  rounds.map(({ result }) => result?.points);
const tellOthers = (): boolean =>
  window.dispatchEvent(
    Object.assign(new Event('storage'), { key: 'habitat-rebuilder:tournament' }),
  );

test('nothing is saved before the first start, and the teams that wait stay the same', () => {
  const tab = openTab();
  const day = tab.today(OWN);
  expect(tab.today({ ...OWN, robotId: 'roller-tube' }).rounds).toEqual(day.rounds);
  expect(loadTournament()).toBeNull();
  tab.start({ ...OWN, crew: true });
  expect(loadTournament()).toMatchObject({ seed: day.seed, crew: true });
});

test('goes on with match four after the page was closed behind match three', () => {
  const tab = openTab();
  for (const points of [100, -20, 300]) expect(play(tab, points)).toBe(true);
  const day = openTab().today(OWN);
  expect(pointsOf(day)).toEqual([100, -20, 300, undefined, undefined]);
  expect(nextMatch(day)!.index).toBe(3);
});

test('a match that was left begins again with other pieces, also in a new tab', () => {
  const first = openTab().start(OWN)!;
  const second = openTab().start(OWN)!;
  expect([first.index, second.index]).toEqual([0, 0]);
  expect(second.rival).toBe(first.rival);
  expect(second.seed).not.toBe(first.seed);
});

test('the robot of the first match stays, whatever is chosen later', () => {
  const tab = openTab();
  play(tab, 100);
  const other = { ...OWN, robotId: 'roller-tube' };
  expect(tab.today(other).robotId).toBe(OWN.robotId);
  tab.renew();
  expect(tab.today(other)).toMatchObject({ robotId: 'roller-tube' });
  expect(tab.today(other).rounds.every(({ starts }) => starts === 0)).toBe(true);
});

describe('two tabs', () => {
  test('both play match one: the faster one counts, and nothing gets lost', () => {
    const [one, other] = [openTab(), openTab()];
    one.start(OWN);
    const inOne = endingOf({ ...loadTournament()!, rounds: started(0) }, { points: 100 });
    other.start(OWN);
    const inOther = endingOf({ ...loadTournament()!, rounds: started(1) }, { points: 200 });
    expect(other.add(inOther)).toBe(true);
    expect(one.add(inOne)).toBe(false);
    expect(pointsOf(loadTournament()!)[0]).toBe(200);
    // And the slower tab goes on with match two.
    expect(one.start(OWN)!.index).toBe(1);
  });
  /** The rounds as they were when the first one had begun so often. */
  const started = (starts: number): Tournament['rounds'] =>
    loadTournament()!.rounds.map((round, i) => (i === 0 ? { ...round, starts } : round));

  test('a tab that waits shows what the other one has played', () => {
    const changed = vi.fn();
    const [one, other] = [openTab(changed), openTab()];
    play(other, 250);
    tellOthers();
    expect(changed).toHaveBeenCalled();
    expect(pointsOf(one.today(OWN))[0]).toBe(250);
  });

  test('a match does not count when the other tab has deleted the tournament', () => {
    const [one, other] = [openTab(), openTab()];
    const day = one.today(OWN);
    one.start(OWN);
    other.renew();
    expect(one.add(endingOf(day, { points: 100 }))).toBe(false);
    expect(loadTournament()).toBeNull();
  });
});

test('the same result again changes nothing', () => {
  const tab = openTab();
  const day = tab.today(OWN);
  tab.start(OWN);
  const result = endingOf(day, { points: 100 });
  expect(tab.add(result)).toBe(true);
  expect(tab.add(result)).toBe(false);
  expect(pointsOf(tab.today(OWN))).toEqual([100, undefined, undefined, undefined, undefined]);
});

test('without storage it lasts as long as the page is open', () => {
  localStorage.setItem = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  const tab = openTab();
  expect(play(tab, 100)).toBe(true);
  expect(play(tab, 200)).toBe(true);
  expect(pointsOf(tab.today(OWN)).slice(0, 2)).toEqual([100, 200]);
  tab.renew();
  expect(pointsOf(tab.today(OWN))[0]).toBeUndefined();
});

test('a team that does not exist any more ends the tournament', () => {
  const tab = openTab();
  play(tab, 100);
  const day = loadTournament()!;
  saveTournament({ ...day, rounds: day.rounds.map((round) => ({ ...round, rival: 'bamboo' })) });
  expect(pointsOf(openTab().today(OWN))[0]).toBeUndefined();
});

test('after the last match there is none to start', () => {
  const tab = openTab();
  for (let i = 0; i < 5; i++) play(tab, 10);
  expect(tab.start(OWN)).toBeNull();
  clearTournament();
});
