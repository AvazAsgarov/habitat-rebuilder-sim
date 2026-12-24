/**
 * Everything that an object remembers, however deep and however private: one entry for each value,
 * named by the way to it. Two moments of a match can be compared like that without a list of what
 * there is to remember, so a value that nobody thought of shows up by itself.
 */
export function everythingIn(
  root: object,
  /** Fields as `Class.field` that are left out, each with the reason. */
  leftOut: Readonly<Record<string, string>>,
): Map<string, unknown> {
  const found = new Map<string, unknown>();
  const seen = new Map<object, string>();

  const look = (value: unknown, path: string): void => {
    if (typeof value === 'function' || value instanceof WeakMap || value instanceof WeakSet) {
      throw new Error(`Nobody can see what ${path} remembers. Save it, or leave it out.`);
    }
    if (typeof value !== 'object' || value === null) return void found.set(path, value);
    const known = seen.get(value);
    // A copy of plain data is as good as the data, so only of other objects it matters which one it is.
    const isPlain = Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype;
    if (known !== undefined && (!isPlain || path.startsWith(`${known}.`))) {
      return void found.set(path, `same as ${known}`);
    }
    seen.set(value, path);
    if (ArrayBuffer.isView(value)) {
      found.set(path, Array.from(value as Float32Array).join());
    } else if (value instanceof Map) {
      for (const [key, item] of value) look(item, `${path}<${nameOf(key, seen)}>`);
    } else if (value instanceof Set) {
      const items = [...value].map((item) => nameOf(item, seen)).sort();
      found.set(path, `{${items.join()}}`);
    } else {
      const owner = value.constructor?.name ?? 'Object';
      for (const [key, item] of Object.entries(value)) {
        if (!(`${owner}.${key}` in leftOut)) look(item, `${path}.${key}`);
      }
    }
  };
  look(root, root.constructor.name);
  return found;
}

const nameOf = (key: unknown, seen: ReadonlyMap<object, string>): string =>
  typeof key === 'object' && key !== null
    ? ((key as { ref?: string }).ref ?? seen.get(key) ?? key.constructor.name)
    : String(key);
