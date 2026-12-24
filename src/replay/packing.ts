/**
 * Rows of whole numbers as short text. Each number is written as its change since the row before, and
 * one column after the other. Most changes are 0 and take a single bit; larger ones take more. This
 * is an Exp-Golomb code, which also video formats use.
 */

/** Changes when the way of packing changes. */
const FORMAT = 1;
/** Bytes before the columns: the format, and a sum over the rest and the number of rows and columns. */
const HEADER = 5;
/** Every column says first how many of the lowest bits its changes are written with. */
const LOW_BITS = 4;
const MOST_LOW_BITS = 14;
/** Instead of that number: this column is 0 in all rows. */
const EMPTY = 15;
/** No number has more bits than this. */
const MOST_BITS = 30;

export function toText(rows: readonly (readonly number[])[]): string {
  const bits = new BitWriter();
  for (let column = 0; column < rows[0]!.length; column++) {
    const changes = rows.map((row, i) => folded(row[column]! - (rows[i - 1]?.[column] ?? 0)));
    if (changes.every((change) => change === 0)) {
      bits.write(EMPTY, LOW_BITS);
      continue;
    }
    const low = bestLow(changes);
    bits.write(low, LOW_BITS);
    for (const change of changes) bits.writeChange(change, low);
  }
  const packed = bits.bytes;
  const sum = checksum([rows.length, rows[0]!.length], packed);
  const header = [FORMAT, sum & 255, (sum >> 8) & 255, (sum >> 16) & 255, sum >>> 24];
  return btoa([...header, ...packed].map((byte) => String.fromCharCode(byte)).join(''));
}

/** The rows again, or null when the text is anything else than so many rows of so many numbers. */
export function fromText(text: string, rowCount: number, columns: number): number[][] | null {
  const bytes = decode(text);
  if (!bytes || bytes.length < HEADER || bytes[0] !== FORMAT) return null;
  const packed = bytes.subarray(HEADER);
  const sum = bytes[1]! + bytes[2]! * 2 ** 8 + bytes[3]! * 2 ** 16 + bytes[4]! * 2 ** 24;
  if (sum !== checksum([rowCount, columns], packed)) return null;

  const bits = new BitReader(packed);
  const rows = Array.from({ length: rowCount }, () => new Array<number>(columns).fill(0));
  for (let column = 0; column < columns; column++) {
    const low = bits.read(LOW_BITS);
    if (low === EMPTY) continue;
    let value = 0;
    for (const row of rows) row[column] = value += unfolded(bits.readChange(low));
    if (bits.isOver) return null;
  }
  return bits.isUsedUp ? rows : null;
}

/** Small changes in both directions become small numbers: 0, -1, 1, -2, 2 are 0, 1, 2, 3, 4. */
const folded = (change: number): number => (change < 0 ? -2 * change - 1 : 2 * change);
const unfolded = (number: number): number => (number % 2 === 1 ? -(number + 1) / 2 : number / 2);

const bitsOf = (number: number): number => 32 - Math.clz32(number);
/** A change is written as its low bits, and before them all higher ones with their count. */
const costOf = (change: number, low: number): number => 2 * bitsOf((change >> low) + 1) - 1 + low;

function bestLow(changes: readonly number[]): number {
  let [best, least] = [0, Infinity];
  for (let low = 0; low <= MOST_LOW_BITS; low++) {
    const cost = changes.reduce((sum, change) => sum + costOf(change, low), 0);
    if (cost < least) [best, least] = [low, cost];
  }
  return best;
}

class BitWriter {
  readonly bytes: number[] = [];
  private free = 0;

  write(value: number, count: number): void {
    for (let bit = count - 1; bit >= 0; bit--) {
      if (this.free === 0) {
        this.bytes.push(0);
        this.free = 8;
      }
      this.free -= 1;
      if ((value >> bit) & 1) this.bytes[this.bytes.length - 1]! |= 1 << this.free;
    }
  }

  writeChange(change: number, low: number): void {
    const high = (change >> low) + 1;
    const count = bitsOf(high);
    this.write(0, count - 1);
    this.write(high, count);
    this.write(change, low);
  }
}

class BitReader {
  private at = 0;
  constructor(private readonly bytes: Uint8Array) {}

  /** It was asked for more than there is. */
  get isOver(): boolean {
    return this.at > 8 * this.bytes.length;
  }

  /** Only the filling of the last byte is left. */
  get isUsedUp(): boolean {
    return !this.isOver && 8 * this.bytes.length - this.at < 8;
  }

  read(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++, this.at++) {
      value = 2 * value + (((this.bytes[this.at >> 3] ?? 0) >> (7 - (this.at & 7))) & 1);
    }
    return value;
  }

  readChange(low: number): number {
    let more = 0;
    while (more < MOST_BITS && !this.isOver && this.read(1) === 0) more += 1;
    const high = 2 ** more + this.read(more) - 1;
    return high * 2 ** low + this.read(low);
  }
}

function decode(text: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

/** The common FNV-1a sum: one changed number changes it. */
function checksum(...parts: readonly Iterable<number>[]): number {
  let sum = 0x811c9dc5;
  for (const part of parts) for (const n of part) sum = Math.imul(sum ^ n, 0x01000193) >>> 0;
  return sum;
}
