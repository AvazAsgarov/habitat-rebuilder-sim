/** Puts the furniture of one part of the hall into a single mesh, with the light of its places. */
import { Color, Mesh, type BufferGeometry } from 'three';
import { add, fromAxisAngle, rotate, type Vec3 } from '../../../shared/math';
import { MAT_THICKNESS } from '../../../spec/field';
import { shadeMore } from '../../shade/later';
import { Sculpt } from '../../shade/sculpt';
import type { Steps } from '../../steps';
import type { Thing } from './corner';
import { furnitureMaterial, Lit, litColor, POINTS } from './scenery';

/** Furniture is so many times larger than the parts of a robot, which the soft shade is made for. */
const GRAIN = 5;

function* shapeOf({ draw }: Thing): Steps<BufferGeometry> {
  const sculpt = new Sculpt();
  draw(sculpt);
  const geometry = sculpt.build({ occlusion: true, floor: 0, grain: GRAIN });
  while (!shadeMore(geometry, POINTS)) yield;
  return geometry;
}

export function* furnish(things: readonly Thing[]): Steps<Mesh> {
  const shapes = new Map<string, BufferGeometry>();
  const lit = new Lit();
  for (const thing of things) {
    let shape = shapes.get(thing.name);
    if (!shape) shapes.set(thing.name, (shape = yield* shapeOf(thing)));
    const position = shape.getAttribute('position');
    const normal = shape.getAttribute('normal');
    const color = shape.getAttribute('color');
    const surface = shape.getAttribute('surface');
    const turn = fromAxisAngle([0, 1, 0], thing.facing);
    const first = lit.next;
    const paint = new Color();
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = add(
        thing.at,
        rotate(turn, [position.getX(i), position.getY(i), position.getZ(i)]),
      );
      const at: Vec3 = [x, y - MAT_THICKNESS, z];
      const facing = rotate(turn, [normal.getX(i), normal.getY(i), normal.getZ(i)]);
      paint.setRGB(color.getX(i), color.getY(i), color.getZ(i));
      lit.point(at, litColor(paint, at, facing, surface.getZ(i)), thing.home ?? [x, z]);
    }
    lit.faces(Array.from(shape.getIndex()!.array), first);
    yield;
  }
  for (const shape of shapes.values()) shape.dispose();
  return new Mesh(lit.build({ name: 'place', isPlace: true }), furnitureMaterial());
}
