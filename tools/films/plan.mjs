/** Lets Vite load the TypeScript sources of the plan, here and in every child process. */
import { runnerImport } from 'vite';

const { module } = await runnerImport('./tools/films/plan.ts', {
  configFile: false,
  logLevel: 'error',
});
await (process.send ? module.work() : module.main());
