/** Opens the page as somebody who has been here before. */
import type { Page } from '@playwright/test';
import manifest from '../../package.json' with { type: 'json' };
import type { BestRun } from '../../src/progress/best-runs';
import type { FriendSettings, SavedResult, Settings, Tournament } from '../../src/progress/types';
import { EDITION } from '../../src/replay/edition';
import { ROBOTS } from '../../src/robots';

/** Fills the browser's storage once, as earlier visits would have. */
export async function visitWith(
  page: Page,
  stored: {
    settings?: Partial<Settings>;
    results?: readonly SavedResult[];
    'best-runs'?: readonly BestRun[];
    /** Ids of the steps of the path that are done. */
    steps?: readonly string[];
    tournament?: Tournament;
  },
): Promise<void> {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('filled')) return;
    sessionStorage.setItem('filled', 'yes');
    for (const [name, value] of Object.entries(data)) {
      localStorage.setItem(
        `habitat-rebuilder:${name}`,
        JSON.stringify({ version: 1, data: value }),
      );
    }
  }, stored);
  await page.goto('/');
}

/** A saved match, as the browser keeps it. */
export const result = (total: number, change: Partial<SavedResult> = {}): SavedResult => ({
  date: '2027-01-02T10:00:00.000Z',
  modeId: 'solo-match',
  robotId: ROBOTS[0]!.id,
  level: 'easy',
  pace: 'calm',
  treeValue: 140,
  seconds: 180,
  total,
  earned: total,
  penalties: 0,
  trees: 0,
  ...change,
});

/** The best run of a drill, as the browser keeps it. */
export const bestRun = (modeId: string, value: number, change: Partial<BestRun> = {}): BestRun => ({
  modeId,
  robotId: ROBOTS[0]!.id,
  pace: 'calm',
  level: 'easy',
  value,
  better: 'lower',
  stars: 3,
  mostStars: 3,
  date: '2027-01-02T10:00:00.000Z',
  version: manifest.version,
  edition: EDITION,
  ...change,
});

/** The second player of two friends, as the settings keep them. */
export const FRIEND: FriendSettings = {
  robotId: ROBOTS[1]!.id,
  level: 'easy',
  pace: null,
  camera: 'driver',
  facing: 'containers',
};
