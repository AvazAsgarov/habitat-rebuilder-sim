/** A chat that shows a link reads the head of the page. It cannot tell us when something is wrong. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const page = readFileSync('index.html', 'utf8');
const site = /https:\/\/[\w-]+\.github\.io\/[\w-]+\//.exec(readFileSync('README.md', 'utf8'))![0];
const said = (name: string): string | undefined =>
  new RegExp(`<meta\\s+property="og:${name}"\\s+content="([^"]*)"`).exec(page)?.[1];

/** Width and height of a JPEG, from the header of its first frame. */
function sizeOf(picture: Buffer): [width: number, height: number] {
  for (let at = 2; at < picture.length; at += 2 + picture.readUInt16BE(at + 2)) {
    const kind = picture[at + 1]!;
    if (kind >= 0xc0 && kind <= 0xc2)
      return [picture.readUInt16BE(at + 7), picture.readUInt16BE(at + 5)];
  }
  throw new Error('No JPEG');
}

test('a shared link has a title, a sentence and a picture of the promised size', () => {
  expect(said('title')).toBe(/<title>(.*)<\/title>/.exec(page)![1]);
  expect(said('description')!.length).toBeGreaterThan(20);
  expect(said('url')).toBe(site);

  const image = said('image')!;
  expect(image.startsWith(site)).toBe(true);
  const picture = readFileSync(`public/${image.slice(site.length)}`);
  expect(sizeOf(picture)).toEqual([Number(said('image:width')), Number(said('image:height'))]);
  // Some chats leave out a picture that is larger.
  expect(picture.length).toBeLessThan(300_000);
});
