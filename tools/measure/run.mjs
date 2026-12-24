/** `npm run measure`: lets Vite load the TypeScript sources, here and in every child process. */
import { runnerImport } from 'vite';

const file = process.send ? './tools/measure/worker.ts' : './tools/measure/main.ts';
const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' });
await module.main(process.argv.slice(2));
