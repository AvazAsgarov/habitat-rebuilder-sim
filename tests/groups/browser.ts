/** `npm run test:e2e -- --shard=1/8` plays one of eight equal groups. See `share.ts`. */
import type { Reporter, TestCase } from '@playwright/test/reporter';
import { groupOf } from './share.ts';
import times from './times.json' with { type: 'json' };

/** The file and the title, as the report shows them. */
const nameOf = (test: TestCase): string => test.titlePath().slice(2).join(' › ');

export default class EqualGroups implements Reporter {
  async preprocess({ config, suite, testRun }: Parameters<Required<Reporter>['preprocess']>[0]) {
    if (!config.shard) return;
    const all = suite.allTests();
    const own = new Set(groupOf(all, nameOf, times.browser, config.shard));
    testRun.skipSharding();
    all.filter((test) => !own.has(test)).forEach((test) => testRun.exclude(test));
  }

  printsToStdio(): boolean {
    return false;
  }
}
