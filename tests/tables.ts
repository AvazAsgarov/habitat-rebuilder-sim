/** Reads the tables of the documents, so that a test can hold them against the code. */
import { readFileSync } from 'node:fs';
import { degrees, INCH } from '../src/spec/units';

/** A document without bold print and without the addresses behind its links. */
export const read = (file: string): string =>
  readFileSync(`docs/${file}`, 'utf8')
    .replaceAll('**', '')
    .replace(/\]\([^)]*\)/g, ']');

/** The rows of the table below a heading. An empty first cell means the same as the one above. */
export function rowsOf(text: string, heading: string): string[][] {
  const part = text.split(/^#+ /m).find((one) => one.startsWith(`${heading}\n`))!;
  let first = '';
  return [...part.matchAll(/^\| (.*) \|$/gm)].slice(1).map(([, line]) => {
    const [name, ...cells] = line!.split('|').map((cell) => cell.trim());
    first = name || first;
    return [first, ...cells];
  });
}

/** A printed number in SI units, and half of its last digit. */
export interface Printed {
  readonly value: number;
  readonly room: number;
}

const POUND = 0.45359237;
/** Those that are not in SI units already. */
const UNITS: Record<string, number> = {
  in: INCH,
  mm: 0.001,
  lb: POUND,
  oz: POUND / 16,
  g: 0.001,
  deg: degrees(1),
  rpm: (2 * Math.PI) / 60,
};
const NUMBER =
  /(?<![\w.])(\d+(?:\.(\d+))?)(?:\/(\d+))?(?: (in|m|mm|lb|oz|kg|g|deg|rpm)\b)?(?: per (\d+))?/g;

/** The numbers of a cell. In "3 x 1 in" both have the same unit. */
export function numbersIn(cell: string): Printed[] {
  let unit = 1;
  const backwards = [...cell.matchAll(NUMBER)].reverse().map((found): Printed => {
    const [, number, digits = '', below = '1', name, many = '1'] = found;
    if (name) unit = UNITS[name] ?? 1;
    const share = unit / Number(below) / Number(many);
    return { value: Number(number) * share, room: (share * 10 ** -digits.length) / 2 };
  });
  return backwards.reverse();
}

/** Two numbers are the same, except for this much. */
export const isAbout = (one: number, other: number, room: number): boolean =>
  Math.abs(one - other) <= room + 1e-9;
