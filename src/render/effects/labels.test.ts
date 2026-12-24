import { Color, LinearSRGBColorSpace, Mesh, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import type { Team } from '../../spec/field';
import { TEAM_COLOR } from '../shade/palette';
import type { Alphabet } from './glyphs';
import { Labels, type Sign } from './labels';
import type { EffectKind } from './plan';

const alphabet: Alphabet = { texture: new Texture(), share: 1, width: () => 0.4, place: () => 0 };
const stand = { x: 100, y: 50, height: 30, strength: 1 };
const sign = (kind: EffectKind, team: Team = 'blue', text = '\u2212100'): Sign => ({
  kind,
  team,
  text,
  word: 'YOU',
});

interface Square {
  readonly box: readonly [left: number, right: number, top: number, bottom: number];
  readonly colors: readonly number[];
}

/** What a sign is made of. */
function squaresOf(draw: (labels: Labels) => void): Square[] {
  const labels = new Labels(4, alphabet);
  labels.begin(200, 100);
  draw(labels);
  labels.end();
  const { geometry } = labels.mesh as Mesh;
  const count = (geometry as unknown as { instanceCount: number }).instanceCount;
  const [spot, tint, edge] = ['spot', 'tint', 'edge'].map((name) => geometry.getAttribute(name));
  return Array.from({ length: count }, (_, i) => {
    const [x, y, w, h] = [spot!.getX(i), spot!.getY(i), spot!.getZ(i), spot!.getW(i)];
    const colors = [tint!, edge!].map((values) =>
      new Color(values.getX(i), values.getY(i), values.getZ(i)).getHex(LinearSRGBColorSpace),
    );
    return { box: [x - w, x + w, y - h, y + h], colors };
  });
}

describe('signs', () => {
  it.each(['gain', 'tree', 'loss', 'undone', 'penalty'] as const)(
    '%s shows the colour of its team, and never that of the other',
    (kind) => {
      for (const [team, other] of [
        ['blue', 'red'],
        ['red', 'blue'],
      ] as const) {
        const colors = squaresOf((labels) => labels.sign(sign(kind, team), stand));
        const used = new Set(colors.flatMap((square) => square.colors));
        expect(used).toContain(TEAM_COLOR[team]);
        expect(used).not.toContain(TEAM_COLOR[other]);
      }
    },
  );

  it('a card names the one who pays on a wide field in the team colour', () => {
    const long = squaresOf((labels) => labels.sign(sign('penalty'), stand));
    // Two plates, three letters and four characters.
    expect(long).toHaveLength(2 + 3 + 4);
    const [card, paper] = long as [Square, Square];
    expect(card.colors[0]).toBe(TEAM_COLOR.blue);
    const [cardWidth, paperWidth] = [card, paper].map(({ box }) => box[1] - box[0]);
    expect(cardWidth! - paperWidth!).toBeGreaterThan(stand.height);
  });

  it('takes no more room than it says, so that others can keep away', () => {
    for (const kind of ['gain', 'tree', 'loss', 'undone', 'penalty'] as const) {
      const labels = new Labels(1, alphabet);
      const { halfWidth, halfHeight } = labels.extent(sign(kind), stand.height);
      // Only the plates: the squares of the letters have empty edges.
      const plates = squaresOf((l) => l.sign(sign(kind), stand)).filter(
        ({ box }) => box[1] - box[0] > 1.2 * stand.height,
      );
      if (kind !== 'gain' && kind !== 'tree') expect(plates.length).toBeGreaterThan(0);
      for (const { box } of plates) {
        expect(box[0]).toBeGreaterThanOrEqual(stand.x - halfWidth - 0.01);
        expect(box[1]).toBeLessThanOrEqual(stand.x + halfWidth + 0.01);
        expect(box[3]).toBeLessThanOrEqual(stand.y + halfHeight + 0.01);
      }
    }
  });

  it('is not drawn at all when there is nothing to show, and never needs more room', () => {
    const labels = new Labels(4, alphabet);
    labels.begin(200, 100);
    labels.end();
    expect(labels.mesh.visible).toBe(false);
    const all = squaresOf((l) => {
      for (let i = 0; i < 4; i++) l.sign(sign('penalty', 'red', '\u2212300'), stand, stand);
      l.mark('red', stand);
    });
    expect(all).toHaveLength(4 * 10 + 1);
  });
});
