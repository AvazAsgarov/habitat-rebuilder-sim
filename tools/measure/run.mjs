/**
 * `npm run measure`, `npm run measure:bot` and so on: lets Vite load the TypeScript sources from the
 * folder that is named first, here and in every child process.
 */
import { runnerImport } from 'vite';

const [folder, ...options] = process.argv.slice(2);
const file = `./tools/${folder}/${process.send ? 'worker' : 'main'}.ts`;
const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' });
await module.main(options);
