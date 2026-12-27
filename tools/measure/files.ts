/** Puts what was measured into the project. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { fillIn, type marksFor } from './table';

/** In the format that the check of all files wants. */
export async function writeFormatted(file: string, text: string): Promise<void> {
  const options = { ...(await resolveConfig(file)), filepath: file };
  writeFileSync(file, await format(text, options));
}

export const writeJson = (file: string, data: unknown): Promise<void> =>
  writeFormatted(file, JSON.stringify(data, null, 2));

/** Changes only what stands between the marks. */
export function fillDocuments(
  files: readonly string[],
  table: string,
  marks?: ReturnType<typeof marksFor>,
): void {
  for (const file of files) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    const filled = fillIn(text, table, marks);
    if (filled !== text) writeFileSync(file, filled);
  }
}
