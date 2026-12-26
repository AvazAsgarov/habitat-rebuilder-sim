// Takes one rule out of the bot, only for a comparison on GitHub. node variant.mjs NAME
import { readFileSync, writeFileSync } from 'node:fs';
const B = 'src/control/bot/';
const VARIANTS = {
  all: [],
  noOpening: [[B + 'play.ts', 'if (isOpening) yield* this.open();', 'void isOpening;']],
  noForesight: [
    [B + 'survey.ts', 'if (!chase || !hunter) return 0;', 'if (chase || !hunter) return 0;'],
    [B + 'survey.ts', 'return isOut(to) && !isOut(from) ? this.shoving.broughtBy(start, to) : 0;', 'void start; void to; void isOut; return 0;'],
  ],
  calmNext: [[B + 'hunter.ts', 'hunted: 0.7', 'hunted: 0.4']],
  noWayOut: [[B + 'play.ts', 'this.escape.failingFor > 0 &&', 'false &&'], [B + 'play.ts', 'escape.failingFor > 0 &&', 'false &&']],
  noPushFree: [[B + 'escape.ts', 'else if (seconds > 0 && mayPush) yield* this.pushFree();', '']],
  noTheirs: [[B + 'pieces.ts', 'const TAKEN = 6;', 'const TAKEN = 0;']],
  // Whoever drives straight this way counts as one that comes after the bot, as before.
  earlySign: [
    [B + 'hunter.ts', 'return !this.isStill && this.player.time - this.pushedAt < REMEMBERS;', 'return !this.isStill && (this.lasted(this.rough, 0.6) || this.lasted(this.straight, 0.15) || this.player.time - this.pushedAt < REMEMBERS);'],
    [B + 'hunter.ts', 'private mayCome: number | null = null;', 'private mayCome: number | null = null; private rough: number | null = null; private straight: number | null = null;'],
    [B + 'hunter.ts', 'this.mayCome = since(', 'this.rough = since(share > Math.cos(0.45), this.rough); this.straight = since(share > Math.cos(0.12), this.straight);\n    this.mayCome = since('],
  ],
};
const name = process.argv[2];
if (!VARIANTS[name]) throw new Error('no variant ' + name);
let used = 0;
for (const [file, from, to] of VARIANTS[name]) {
  const code = readFileSync(file, 'utf8');
  if (!code.includes(from)) { if (name === 'noWayOut') continue; throw new Error(`${file}: not found: ${from}`); }
  writeFileSync(file, code.replace(from, () => to)); used++;
}
if (VARIANTS[name].length && !used) throw new Error('nothing changed');
console.log(name, used);
