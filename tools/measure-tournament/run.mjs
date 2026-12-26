/** `npm run measure:tournament`: lets Vite load the TypeScript sources, here and in every child process. */
import { runnerImport } from 'vite';

const name = process.send ? 'worker' : 'main';
const { module } = await runnerImport(`./tools/measure-tournament/${name}.ts`, {
  configFile: false,
  logLevel: 'error',
});
await module.main(process.argv.slice(2));
