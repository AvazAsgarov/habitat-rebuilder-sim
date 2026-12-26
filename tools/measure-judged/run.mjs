/** `npm run measure:judged`: lets Vite load the TypeScript sources, here and in every child process. */
import { runnerImport } from 'vite';

const file = process.send ? './tools/measure-judged/worker.ts' : './tools/measure-judged/main.ts';
const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' });
await module.main(process.argv.slice(2));
