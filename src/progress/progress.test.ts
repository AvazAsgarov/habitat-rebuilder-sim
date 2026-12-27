import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  bestResult,
  chooseFor,
  clearResults,
  clearSteps,
  friendOn,
  isKnown,
  isSaved,
  keepStep,
  loadResults,
  loadSettings,
  loadSteps,
  markKnown,
  paceOf,
  saveResult,
  saveSettings,
  type FinishedMatch,
  type SavedResult,
} from './index';

class FakeStorage {
  readonly items = new Map<string, string>();
  getItem = (key: string): string | null => this.items.get(key) ?? null;
  setItem = (key: string, value: string): void => void this.items.set(key, value);
  removeItem = (key: string): void => void this.items.delete(key);
}

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

const match = (total: number, change: Partial<FinishedMatch> = {}): FinishedMatch => ({
  modeId: 'solo-match',
  robotId: 'class-bot-plus',
  level: 'easy',
  pace: 'calm',
  treeValue: 140,
  seconds: 180,
  score: { total, earned: total + 70, endPenalties: -20, playPenalties: -50, trees: 1 },
  ...change,
});

/** Overwrites everything that was stored with something else. */
const damage = (value: string): void => {
  for (const key of storage.items.keys()) storage.items.set(key, value);
};
const editStored = (edit: (stored: Record<string, unknown>) => void): void => {
  for (const [key, text] of storage.items) {
    const stored = JSON.parse(text) as Record<string, unknown>;
    edit(stored);
    storage.items.set(key, JSON.stringify(stored));
  }
};

describe('settings', () => {
  const mine = {
    ...DEFAULT_SETTINGS,
    level: 'hard',
    treeValue: 90,
    breakdowns: true,
    camera: 'claw',
    quality: 'fast',
    volume: 0,
    modeId: 'solo-match',
  } as const;

  test('are kept', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    saveSettings(mine);
    expect(loadSettings()).toEqual(mine);
  });

  test('a change keeps what another tab has changed meanwhile', () => {
    const here = loadSettings();
    saveSettings({ ...here, robotId: 'roller-tube', level: 'hard' }, here);
    saveSettings({ ...here, pieceLook: 'white' }, here);
    expect(loadSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      robotId: 'roller-tube',
      level: 'hard',
      pieceLook: 'white',
    });
  });

  test('the speed follows the level until the player chooses one, also with old settings', () => {
    saveSettings({ ...DEFAULT_SETTINGS, level: 'hard' });
    editStored((stored) => delete (stored.data as Record<string, unknown>).pace);
    const old = loadSettings();
    expect(paceOf(old)).toBe('normal');
    expect(paceOf({ ...old, level: 'easy' })).toBe('calm');

    saveSettings({ ...old, pace: 'full' }, old);
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const before = loadSettings();
      saveSettings({ ...before, level }, before);
      expect(paceOf(loadSettings())).toBe('full');
    }
  });

  test('damaged storage gives the defaults', () => {
    for (const text of ['{', 'null', '7', '[]', '"x"', '{"version":1}', '{"version":1,"data":3}']) {
      saveSettings(mine);
      damage(text);
      expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    }
  });

  test('an unknown version gives the defaults', () => {
    saveSettings(mine);
    editStored((stored) => (stored.version = 99));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  test('one bad value does not cost the others', () => {
    saveSettings(mine);
    editStored((stored) => {
      const data = stored.data as Record<string, unknown>;
      data.camera = 'moon';
      data.robotId = 'a robot that was removed';
      data.treeValue = '90';
      data.breakdowns = 'on';
      data.volume = 11;
      data.modeId = 7;
    });
    const { camera, robotId, treeValue, breakdowns, volume, modeId } = DEFAULT_SETTINGS;
    const usual = { camera, robotId, treeValue, breakdowns, volume, modeId };
    expect(loadSettings()).toEqual({ ...mine, ...usual });
  });
});

describe('a hint is shown until the player has used it', () => {
  test('once used, it stays away', () => {
    expect(isKnown('turn-picture')).toBe(false);
    markKnown('turn-picture');
    expect(isKnown('turn-picture')).toBe(true);
  });

  test('damaged storage shows it again', () => {
    markKnown('turn-picture');
    editStored((stored) => (stored.data = { 'turn-picture': true }));
    expect(isKnown('turn-picture')).toBe(false);
    damage('not json');
    expect(isKnown('turn-picture')).toBe(false);
  });
});

describe('results', () => {
  test('results from before there were speeds load, and count as played at full speed', () => {
    saveResult(match(100));
    editStored((stored) => delete (stored.data as Record<string, unknown>[])[0]!.pace);
    const results = saveResult(match(50));
    expect(results.map(({ total, pace }) => [total, pace])).toEqual([
      [50, 'calm'],
      [100, 'full'],
    ]);
  });

  test('a match in which the robot could break says so, all others stay as they were', () => {
    const [plain] = saveResult(match(100));
    expect(plain).not.toHaveProperty('breakdowns');
    const damage = { hardHits: 0, worn: [] };
    saveResult(match(50, { damage }));
    expect(loadResults().map(({ breakdowns }) => breakdowns)).toEqual([true, undefined]);
    editStored((stored) => ((stored.data as Record<string, unknown>[])[0]!.breakdowns = 'maybe'));
    expect(loadResults().map(({ total }) => total)).toEqual([100]);
  });

  test('the best score counts whatever the speed was, and says it', () => {
    saveResult(match(700, { pace: 'full' }));
    const results = saveResult(match(300));
    expect(bestResult(results, results[0]!)).toMatchObject({ total: 700, pace: 'full' });
  });

  test('a finished match is kept, newest first', () => {
    saveResult(match(100), new Date('2027-01-02T10:00:00Z'));
    const list = saveResult(match(200), new Date('2027-01-03T10:00:00Z'));
    expect(list.map((result) => result.total)).toEqual([200, 100]);
    expect(loadResults()).toEqual(list);
    expect(list[1]).toEqual({
      date: '2027-01-02T10:00:00.000Z',
      modeId: 'solo-match',
      robotId: 'class-bot-plus',
      level: 'easy',
      pace: 'calm',
      treeValue: 140,
      seconds: 180,
      total: 100,
      earned: 170,
      penalties: -70,
      trees: 1,
    } satisfies SavedResult);
  });

  test('a match against a bot keeps the opponent and its points', () => {
    const opponent = { robotId: 'tree-lifter', skill: 'regular', score: { total: 280 } } as const;
    const [saved] = saveResult(match(100, { modeId: 'bot-match', opponent }));
    expect(saved!.opponent).toEqual({ robotId: 'tree-lifter', skill: 'regular', total: 280 });
    expect(loadResults()).toEqual([saved]);
  });

  test('results without an opponent, as versions 0.1 and 0.2 saved them, still load', () => {
    const old =
      '{"version":1,"data":[{"date":"2026-12-24T09:00:00.000Z","modeId":"solo-match",' +
      '"robotId":"class-bot-plus","level":"easy","treeValue":140,"seconds":180,"total":-20,' +
      '"earned":130,"penalties":-150,"trees":0}]}';
    storage.setItem('habitat-rebuilder:results', old);
    expect(loadResults()).toMatchObject([{ total: -20, earned: 130, pace: 'full' }]);
    expect(loadResults()[0]).not.toHaveProperty('opponent');
    expect(saveResult(match(50))).toHaveLength(2);
  });

  test('a match with a damaged opponent is left out', () => {
    saveResult(match(10));
    editStored((stored) => {
      const [good] = stored.data as Record<string, unknown>[];
      const bot = { robotId: 'tree-lifter', skill: 'rookie', total: 5 };
      const broken = [null, {}, { ...bot, skill: 'master' }, { ...bot, total: '5' }];
      (stored.data as unknown[]).push(...broken.map((opponent) => ({ ...good, opponent })));
      (stored.data as unknown[]).push({ ...good, total: 11, opponent: bot });
    });
    expect(loadResults().map((result) => result.total)).toEqual([10, 11]);
  });

  test('a match that could not be saved is saved together with the next one', () => {
    const day = (date: number) => new Date(Date.UTC(2027, 0, date));
    let known = saveResult(match(10), day(1));
    const { setItem } = storage;
    storage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    known = saveResult(match(20), day(2), known);
    expect(known.map(({ total }) => total)).toEqual([20, 10]);
    expect(isSaved(known[0]!)).toBe(false);
    storage.setItem = setItem;
    known = saveResult(match(30), day(3), known);
    expect(known.map(({ total }) => total)).toEqual([30, 20, 10]);
    expect(loadResults()).toEqual(known);
  });

  test('only the newest 200 are kept', () => {
    for (let total = 0; total < 205; total++) saveResult(match(total));
    const results = loadResults();
    expect(results).toHaveLength(200);
    expect(results[0]!.total).toBe(204);
    expect(results.at(-1)!.total).toBe(5);
  });

  test('a record stays, however many matches follow', () => {
    saveResult(match(900));
    saveResult(match(800, { treeValue: 90 }));
    saveResult(match(700, { robotId: 'tree-lifter' }));
    saveResult(match(600, { modeId: 'free-practice' }));
    saveResult(match(-90, { modeId: 'free-practice', robotId: 'tree-lifter' }));
    for (let total = 0; total < 300; total++) saveResult(match(total));
    const results = loadResults();
    expect(results).toHaveLength(200);
    expect(results.slice(-5).map((result) => result.total)).toEqual([-90, 600, 700, 800, 900]);
    expect(results.slice(0, 2).map((result) => result.total)).toEqual([299, 298]);
    // An old record makes room as soon as it is beaten.
    expect(saveResult(match(901)).map((result) => result.total)).not.toContain(900);
  });

  test('a record on Hard outlives a better one on Easy', () => {
    saveResult(match(440, { level: 'hard' }));
    saveResult(match(450));
    for (let total = 0; total < 300; total++) saveResult(match(total, { level: 'medium' }));
    const results = loadResults();
    expect(results).toHaveLength(200);
    expect(results.slice(-2)).toMatchObject([
      { total: 450, level: 'easy' },
      { total: 440, level: 'hard' },
    ]);
    expect(bestResult(results, results[0]!)).toMatchObject({ total: 450, level: 'easy' });
  });

  test('says whether the browser really keeps a result', () => {
    expect(isSaved(saveResult(match(10))[0]!)).toBe(true);
    storage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    expect(isSaved(saveResult(match(20), new Date('2027-01-02T10:00:00Z'))[0]!)).toBe(false);
  });

  test('damaged entries are left out, the rest survives', () => {
    saveResult(match(10));
    saveResult(match(20));
    editStored((stored) => {
      (stored.data as unknown[]).push(null, { total: 5 }, 'x');
      ((stored.data as Record<string, unknown>[])[0] as Record<string, unknown>).total = null;
    });
    expect(loadResults().map((result) => result.total)).toEqual([10]);
    damage('not json');
    expect(loadResults()).toEqual([]);
    expect(saveResult(match(30)).map((result) => result.total)).toEqual([30]);
  });

  test('can be cleared without losing the settings', () => {
    saveSettings({ ...DEFAULT_SETTINGS, level: 'hard' });
    saveResult(match(10));
    clearResults();
    expect(loadResults()).toEqual([]);
    expect(loadSettings().level).toBe('hard');
  });

  test('the best result compares only matches of the same mode, robot and tree value', () => {
    saveResult(match(100));
    saveResult(match(300, { treeValue: 90 }));
    saveResult(match(400, { modeId: 'free-practice' }));
    saveResult(match(500, { robotId: 'tree-lifter' }));
    saveResult(match(250));
    saveResult(match(-50));
    const results = loadResults();
    const best = (modeId: string, robotId: string, treeValue: 90 | 140) =>
      bestResult(results, { modeId, robotId, treeValue })?.total;
    expect(best('solo-match', 'class-bot-plus', 140)).toBe(250);
    expect(best('solo-match', 'class-bot-plus', 90)).toBe(300);
    expect(best('solo-match', 'tree-lifter', 140)).toBe(500);
    expect(best('free-practice', 'tree-lifter', 140)).toBeUndefined();
    expect(best('other', 'class-bot-plus', 140)).toBeUndefined();
    expect(bestResult([], results[0]!)).toBeNull();
  });

  test('a match against a bot that was stopped is never the best, a solo match can be', () => {
    const opponent = { robotId: 'tree-lifter', skill: 'regular', score: { total: 0 } } as const;
    const duel = { modeId: 'bot-match', opponent };
    saveResult(match(300, duel));
    const results = saveResult(match(900, { ...duel, seconds: 179.9 }));
    expect(results).toHaveLength(2);
    expect(bestResult(results, results[0]!)?.total).toBe(300);
    const solo = saveResult(match(400, { seconds: 100 }));
    expect(bestResult(solo, solo[0]!)?.total).toBe(400);
  });

  test('a match in which the player went back is kept, but it is never the best', () => {
    saveResult(match(300));
    const results = saveResult(match(700, { rewinds: 2 }));
    expect(results[0]).toMatchObject({ total: 700, rewinds: 2 });
    expect(loadResults()).toEqual(results);
    expect(bestResult(results, results[0]!)?.total).toBe(300);
    expect(bestResult(results.slice(0, 1), results[0]!)).toBeNull();
  });

  test('a match without going back says nothing about it', () => {
    expect(saveResult(match(300, { rewinds: 0 }))[0]).not.toHaveProperty('rewinds');
  });

  test('results of a robot that no longer exists are still there', () => {
    saveResult(match(70, { robotId: 'a robot that was removed' }));
    expect(loadResults().map((result) => result.total)).toEqual([70]);
  });
});

describe('two people', () => {
  const crew = (total: number) => match(total, { crew: true });
  const againstFriend = (mine: number, theirs: number) =>
    match(mine, {
      modeId: 'friend-match',
      opponent: { robotId: 'tree-lifter', score: { total: theirs } },
    });

  test('choose their keys, who drives and what the friend plays with', () => {
    const friend = {
      robotId: 'tree-lifter',
      level: 'hard',
      pace: 'full',
      camera: 'top',
      facing: 'nursery',
    } as const;
    const first = { ...friend, robotId: 'roller-tube', level: 'medium' } as const;
    const chosen = {
      crew: true,
      driver: 'right',
      keySet: 'letters',
      keysChecked: ['friends-arrows', 'crew-letters'],
      first,
      friend,
    } as const;
    saveSettings({ ...DEFAULT_SETTINGS, ...chosen });
    const loaded = loadSettings();
    expect(loaded).toEqual({
      ...DEFAULT_SETTINGS,
      ...chosen,
      keysChecked: expect.arrayContaining([...chosen.keysChecked]),
    });
    expect(loaded.keysChecked).toHaveLength(2);
  });

  test('settings of older versions know nothing of them, and bad ones cost nothing else', () => {
    const editData = (edit: (data: Record<string, unknown>) => void): void =>
      editStored(({ data }) => edit(data as Record<string, unknown>));
    const mine = { ...DEFAULT_SETTINGS, level: 'hard' } as const;
    const usual = friendOn(DEFAULT_SETTINGS, 'right');
    const chosen = { crew: true, driver: 'right', keySet: 'letters' } as const;
    const saved = { ...mine, ...chosen, first: mine, facing: 'nursery' } as const;
    saveSettings({ ...saved, keysChecked: ['crew-letters'] });
    editData((data) => {
      for (const name of [...Object.keys(chosen), 'first', 'friend', 'keysChecked', 'facing']) {
        delete data[name];
      }
    });
    expect(loadSettings()).toEqual(mine);
    editData((data) => {
      data.driver = 'middle';
      data.keySet = 7;
      data.first = [];
      data.facing = 'wall';
      data.keysChecked = ['crew-feet', 3];
      data.friend = { robotId: 'gone', level: 'hard', pace: 'warp', camera: null };
    });
    expect(loadSettings()).toEqual({ ...mine, friend: { ...usual, level: 'hard' } });
    // Before version 1.0 a friend who had chosen nothing was kept as well. That was no choice.
    editData((data) => (data.friend = usual));
    expect(loadSettings()).toEqual(mine);
    editData((data) => (data.first = { ...usual, pace: 'full' }));
    expect(loadSettings()).toMatchObject({ first: { pace: 'full' }, friend: usual });
    editData((data) => (data.first = null));
    editData((data) => {
      data.friend = 'nobody';
      // Nobody knows any more what was checked.
      data.keysChecked = true;
    });
    expect(loadSettings()).toEqual(mine);
  });

  test('choose for a match against each other, and nobody plays with it alone', () => {
    const alone = { ...DEFAULT_SETTINGS, robotId: 'tree-lifter', level: 'hard' } as const;
    // Until one of them has chosen, both have what the first one knows from playing alone.
    expect(friendOn(alone, 'left')).toMatchObject({ robotId: 'tree-lifter', level: 'hard' });
    expect(friendOn(alone, 'right')).toEqual(friendOn(alone, 'left'));
    const left = { ...alone, ...chooseFor(alone, 'left', { robotId: 'roller-tube' }) };
    expect(left.robotId).toBe('tree-lifter');
    expect(friendOn(left, 'left')).toMatchObject({ robotId: 'roller-tube', level: 'hard' });
    expect(friendOn(left, 'right')).toEqual(friendOn(alone, 'right'));
    const both = { ...left, ...chooseFor(left, 'right', { camera: 'top' }) };
    expect(both).toMatchObject({ camera: 'driver', first: left.first });
    expect(friendOn(both, 'right')).toEqual({ ...friendOn(left, 'right'), camera: 'top' });
    // From then on, what the first one plays with alone changes neither of them.
    const later = { ...both, pace: 'full' } as const;
    expect(friendOn(later, 'left')).toEqual(friendOn(both, 'left'));
  });

  test('find their matches again', () => {
    saveResult(crew(300));
    saveResult(againstFriend(90, 140));
    const [duel, shared] = loadResults();
    expect(shared).toMatchObject({ total: 300, crew: true });
    expect(shared).not.toHaveProperty('opponent');
    expect(duel).toMatchObject({ total: 90, opponent: { robotId: 'tree-lifter', total: 140 } });
    expect(duel!.opponent).not.toHaveProperty('skill');
    expect(duel).not.toHaveProperty('crew');
  });

  test('have no best result, and never beat the one of a player alone', () => {
    saveResult(match(100));
    saveResult(crew(900));
    const results = saveResult(againstFriend(800, 0));
    expect(bestResult(results, match(0))?.total).toBe(100);
    expect(bestResult(results, crew(0))).toBeNull();
    expect(bestResult(results, againstFriend(0, 0))).toBeNull();
  });
});

describe('steps that were reached in the middle of a match', () => {
  test('are kept once each, and can be deleted', () => {
    expect(loadSteps()).toEqual([]);
    keepStep('first-block');
    keepStep('first-tree');
    expect(keepStep('first-block')).toEqual(['first-block', 'first-tree']);
    expect(loadSteps()).toEqual(['first-block', 'first-tree']);
    clearSteps();
    expect(loadSteps()).toEqual([]);
  });

  test('damaged storage gives none, or the good ones', () => {
    keepStep('first-block');
    editStored((stored) => (stored.data = ['first-block', 7, null]));
    expect(loadSteps()).toEqual(['first-block']);
    damage('{');
    expect(loadSteps()).toEqual([]);
  });

  test('are known until the page closes when the browser cannot keep them', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(keepStep('first-tree', keepStep('first-block'))).toEqual(['first-block', 'first-tree']);
  });
});

describe('without storage nothing breaks', () => {
  const works = () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow();
    expect(loadResults()).toEqual([]);
    expect(saveResult(match(40)).map((result) => result.total)).toEqual([40]);
    expect(() => clearResults()).not.toThrow();
    // Results last at least as long as the page is open.
    let known: SavedResult[] = [];
    for (const total of [140, 90, 10]) known = saveResult(match(total), new Date(), known);
    expect(known.map((result) => result.total)).toEqual([10, 90, 140]);
  };

  test('when the browser has none', () => {
    vi.stubGlobal('localStorage', undefined);
    works();
  });

  test('when the browser blocks it', () => {
    vi.unstubAllGlobals();
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    try {
      works();
    } finally {
      delete (globalThis as { localStorage?: unknown }).localStorage;
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });

  test('when it is full', () => {
    storage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    works();
  });
});
