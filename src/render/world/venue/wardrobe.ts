/** What people wear. Calm colours: on the field, only the pieces and the teams are bright. */
import type { Clothes, Hair } from './figure';
import type { PoseId } from './poses';

export const TOPS = [
  0x6f8fa0, 0xbfa97f, 0x55657d, 0xa9785f, 0x76896c, 0xcdc8bc, 0x4d5661, 0x8d819c, 0xa3b7bf,
  0xb08f86, 0x5f7f7c, 0x8e8a83,
] as const;
export const BOTTOMS = [0x46566f, 0x3a4048, 0x6b6257, 0x2f343b, 0x8d8370, 0x566275] as const;
export const SHOES = [0x33363b, 0xaaa8a1, 0x51473f, 0x44494f] as const;
export const SKINS = [0xe3bfa2, 0xcfa284, 0xb27e5e, 0x8a5c43, 0x68463a] as const;
export const HAIRS = [0x2b2624, 0x3b2f29, 0x59463a, 0x82694e, 0x201f22, 0x85837f] as const;
/** Phones and control pads. */
export const GADGETS = [0x2b2f34] as const;
/** The shirts of the people who work here. */
export const STAFF = 0x3c4754;

/** Everybody in the hall is one of these, with colours and a size of their own. */
export interface Model extends Clothes {
  readonly pose: PoseId;
}

const model = (pose: PoseId, hair: Hair, sleeves: number, girth: number, skirt = false): Model => ({
  pose,
  hair,
  sleeves,
  girth,
  skirt,
});

export const MODELS = [
  model('waits', 'short', 0.42, 1.02),
  model('waits', 'long', 2, 0.92, true),
  model('folds', 'short', 2, 1.14),
  model('folds', 'bun', 0.42, 0.95),
  model('rests', 'cap', 2, 1),
  model('rests', 'bob', 2, 0.96),
  model('films', 'bob', 0.42, 0.98),
  model('films', 'short', 2, 1.08),
  model('sits', 'short', 2, 1.06),
  model('sits', 'scarf', 2, 0.98),
  model('sits', 'long', 0.42, 0.93),
  model('sitsForward', 'cap', 0.42, 1.02),
  model('sitsForward', 'bob', 2, 0.96),
  model('types', 'short', 0.42, 1.02),
  model('types', 'bun', 2, 0.95),
  model('mends', 'short', 0.42, 1),
  model('mends', 'long', 2, 0.94),
  model('drives', 'short', 0.42, 1),
  model('sitsLow', 'bob', 0.42, 0.98),
  model('sitsLow', 'short', 2, 1.05),
  model('sitsLow', 'cap', 0.42, 1),
] as const satisfies readonly Model[];
