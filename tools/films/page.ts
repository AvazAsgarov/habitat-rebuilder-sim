/** Builds the page of a film out of its shots, so that nobody has to add up seconds by hand. */

export interface Words {
  readonly text: string;
  /** Seconds after the beginning of the shot. They may stay into the next shots. */
  readonly from: number;
  readonly to: number;
  /** A yellow strip, one lower down, or the small black one above it. */
  readonly look?: 'title' | 'title-low' | 'label';
}
export interface Shot {
  readonly take: string;
  /** How much of the take the film shows. A take is a little longer than that. */
  readonly seconds: number;
  readonly words?: readonly Words[];
  /** The end of the film: the name, the address and a small line. */
  readonly ending?: { readonly name: string; readonly address: string; readonly note: string };
}

const sum = (shots: readonly Shot[]): number =>
  Number(shots.reduce((all, { seconds }) => all + seconds, 0).toFixed(3));

/** The second in which a take begins in the film. */
export function beginOf(shots: readonly Shot[], take: string): number {
  const i = shots.findIndex((shot) => shot.take === take);
  if (i < 0) throw new Error(`No shot shows ${take}`);
  return sum(shots.slice(0, i));
}

const clip = (id: string, look: string, from: number, long: number, track: number): string =>
  `id="${id}" class="clip ${look}" data-start="${from.toFixed(3)}" data-duration="${long.toFixed(3)}" data-track-index="${track}"`;
const tape = (text: string): string => `<p class="tape">${text}</p>`;

export function pageOf(title: string, shots: readonly Shot[]): string {
  const total = sum(shots);
  const clips: string[] = [];
  const moves: string[] = [];
  for (const { take, seconds, words = [], ending } of shots) {
    const begin = beginOf(shots, take);
    clips.push(
      `<video ${clip(`${take}-take`, 'take', begin, seconds, 0)} src="assets/takes/${take}.mp4" muted playsinline></video>`,
    );
    words.forEach(({ text, from, to, look = 'title' }, i) => {
      const id = `${take}-words-${i}`;
      if (begin + to > total) throw new Error(`"${text}" stays longer than the film`);
      const [style, track] = look === 'label' ? ['label', 2] : [`title ${look}`, 1];
      clips.push(
        `<div ${clip(id, style, begin + from, to - from, track)}><div id="${id}-strip">${tape(text)}</div></div>`,
      );
      moves.push(`lay(tl, '#${id}-strip', ${begin + from}, ${begin + to});`);
    });
    if (!ending) continue;
    const from = begin + 0.12;
    const lines = Object.entries(ending).map(([line, text], i) => {
      moves.push(`lay(tl, '#ending-${line}', ${from + 0.25 * i});`);
      return `<div id="ending-${line}" class="${line}">${tape(text)}</div>`;
    });
    clips.push(`<div ${clip('ending', 'closing', from, total - from, 1)}>${lines.join('')}</div>`);
  }
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <link rel="stylesheet" href="assets/look.css" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <script src="assets/tape.js"></script>
  </head>
  <body>
    <div id="root" class="root" data-margin="0.04" data-composition-id="main" data-start="0" data-duration="${total}" data-fps="60" data-width="1920" data-height="1080">
      ${clips.join('\n      ')}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      ${moves.join('\n      ')}
      window.__timelines['main'] = tl;
    </script>
  </body>
</html>
`;
}
