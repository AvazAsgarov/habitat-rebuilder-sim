/** `npm run measure:bot`: lets Vite load the TypeScript sources, here and in every child process. */
import { runnerImport } from 'vite';

const file = process.send ? './tools/measure-bot/worker.ts' : './tools/measure-bot/main.ts';
const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' });
await module.main(process.argv.slice(2));
