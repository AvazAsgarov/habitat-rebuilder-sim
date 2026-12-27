/** A new situation from a seed: two or three things that are worth doing, and time for one or two. */
import { createRandom, type Random } from '../../shared/random';
import type { PieceKind } from '../../spec/pieces';
import { RULES } from '../../spec/rules';
import type { Place, Spot } from './field';
import type { LoosePiece, Stack } from './scene';
import type { Choice, Situation } from './situation';

/** Something that one trip can do. */
interface Offer {
  readonly id: string;
  readonly kind: PieceKind;
  /** It lies on the own side and costs points there. */
  readonly isLoose: boolean;
  readonly title: string;
  readonly points: number;
  readonly why: string;
  /** Where the piece goes, and on how many blocks. */
  readonly at: Spot;
  readonly on: number;
}

const LOOSE = -RULES['P-LOOSE'].points;
const FIRST = RULES['S-BLOCK1'].points;
const SECOND = RULES['S-BLOCK2'].points;
const CONE = RULES['S-CONE'].points + RULES['S-TREE'].points;

/** Where the pieces may lie: before the own containers and in the near half of the nursery. */
const YARD = { x: [0.5, 1.3], z: [-1.22, -0.98] } as const;
const NURSERY = { x: [0.34, 0.66], z: [0.6, 1.15] } as const;
/** Between two pieces, in metres, so that the open claw has room. */
const APART = 0.24;
const SIDE = 0.055;
const QUARTER = Math.PI / 2;

/** What can be done with these stacks. Without the right stack a piece is worth less. */
function offersFor(one: Spot | null, two: Spot | null, empty: Spot): Offer[] {
  return [
    {
      id: 'loose-block',
      kind: 'block',
      isLoose: true,
      title: one ? 'Loose block onto the single block' : 'Loose block into an empty container',
      points: LOOSE + (one ? SECOND : FIRST),
      why: one
        ? `Off the mat the loose block saves ${LOOSE}, and on the single block it earns ${SECOND} more.`
        : `Off the mat the loose block saves ${LOOSE}, and in a container it earns ${FIRST} more.`,
      at: one ?? empty,
      on: one ? 1 : 0,
    },
    {
      id: 'loose-cone',
      kind: 'cone',
      isLoose: true,
      title: two ? 'Loose cone onto the two blocks' : 'Loose cone off the mat',
      points: LOOSE + (two ? CONE : 0),
      why: two
        ? `Off the mat the loose cone saves ${LOOSE}, and on the two blocks it finishes a tree.`
        : `Off the mat the loose cone saves ${LOOSE}, and nothing else here brings as much.`,
      at: two ?? empty,
      on: two ? 2 : 0,
    },
    {
      id: 'cone',
      kind: 'cone',
      isLoose: false,
      title: 'Cone from the nursery onto the two blocks',
      points: two ? CONE : 0,
      why: 'The cone finishes a tree, and no other trip brings as much.',
      at: two ?? empty,
      on: 2,
    },
    {
      id: 'block',
      kind: 'block',
      isLoose: false,
      title: one ? 'Block from the nursery onto the single block' : 'Block from the nursery',
      points: one ? SECOND : FIRST,
      why: 'Nothing is lost here, so every block earns.',
      at: one ?? empty,
      on: one ? 1 : 0,
    },
  ];
}

export function newSituation(seed: number): Situation {
  const random = createRandom(seed);
  const spots = shuffled([0, 1, 2, 3], random).map((container): Spot => ({
    container,
    outwards: random() < 0.5 ? SIDE : -SIDE,
  }));
  const [first, second, empty, full] = spots as [Spot, Spot, Spot, Spot];
  const missing = random();
  const one = missing < 0.2 ? null : first;
  const two = missing > 0.8 ? null : second;
  const offers = shuffled(
    offersFor(one, two, empty).filter(({ points }) => points > 0),
    random,
  )
    .slice(0, random() < 0.5 ? 2 : 3)
    .sort((a, b) => b.points - a.points);
  const loose = offers.reduce<LoosePiece[]>((pieces, { kind, isLoose }) => {
    const at = freePlace(isLoose ? YARD : NURSERY, pieces, random);
    return [...pieces, { kind, at }];
  }, []);
  const stacks: Stack[] = [
    ...(one ? [{ at: one, pieces: ['block'] } as const] : []),
    ...(two ? [{ at: two, pieces: ['block', 'block'] } as const] : []),
    // A tree from before.
    ...(random() < 0.6 ? [{ at: full, pieces: ['block', 'block', 'cone'] } as const] : []),
  ];
  return {
    id: 'new',
    title: 'A new situation',
    scene: {
      loose,
      stacks,
      robot:
        random() < 0.5
          ? { at: [0.75 + 0.4 * random(), -0.6], turned: 0 }
          : { at: [1.1, 0.95], turned: -QUARTER },
    },
    choices: offers.map(({ id, title, points, kind, at, on }, i): Choice => ({
      id,
      title,
      points,
      plan: [{ take: i }, { put: kind, at, on }],
    })) as [Choice, Choice, ...Choice[]],
    why: offers[0]!.why,
  };
}

function shuffled<T>(list: readonly T[], random: Random): T[] {
  const left = [...list];
  return list.map(() => left.splice(Math.floor(random() * left.length), 1)[0]!);
}

/** The place, out of some at random, that is farthest from all others if none is far enough. */
function freePlace(
  { x, z }: typeof YARD | typeof NURSERY,
  others: readonly LoosePiece[],
  random: Random,
): Place {
  const room = ([px, pz]: Place): number =>
    Math.min(APART, ...others.map(({ at }) => Math.hypot(at[0] - px, at[1] - pz)));
  const places = Array.from({ length: 20 }, (): Place => [
    x[0] + (x[1] - x[0]) * random(),
    z[0] + (z[1] - z[0]) * random(),
  ]);
  return places.reduce((best, place) => (room(place) > room(best) ? place : best));
}
