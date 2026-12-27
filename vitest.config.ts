import { defineConfig, mergeConfig } from 'vitest/config';
import { EqualGroups } from './tests/groups/units.ts';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['{src,tests,tools}/**/*.test.ts'],
      testTimeout: 60_000,
      hookTimeout: 60_000,
      sequence: { sequencer: EqualGroups },
    },
  }),
);
