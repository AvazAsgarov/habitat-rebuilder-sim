/**
 * The browser's local storage, which may be missing, blocked, full or damaged. Losing a result is
 * a pity, stopping the game over it would be worse: every problem here ends in "nothing stored".
 */
const VERSION = 1;
const PREFIX = 'habitat-rebuilder:';

/** The stored value, or null when there is none that this version understands. */
export function read(name: string): unknown {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PREFIX + name) ?? 'null');
    return isRecord(stored) && stored.version === VERSION ? stored.data : null;
  } catch {
    return null;
  }
}

/** Returns false when the browser did not take it. */
export function write(name: string, data: unknown): boolean {
  return attempt(() =>
    localStorage.setItem(PREFIX + name, JSON.stringify({ version: VERSION, data })),
  );
}

export function remove(name: string): void {
  attempt(() => localStorage.removeItem(PREFIX + name));
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function attempt(action: () => void): boolean {
  try {
    action();
    return true;
  } catch {
    // Blocked or full: play on without saving.
    return false;
  }
}
