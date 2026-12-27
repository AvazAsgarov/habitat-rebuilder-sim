/** Many copies of one flat square in a single draw call. A shader puts each copy in its place. */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
} from 'three';

export class Squares extends InstancedBufferGeometry {
  constructor(private readonly capacity: number) {
    super();
    const square = new PlaneGeometry(2, 2);
    this.index = square.index;
    this.setAttribute('position', square.getAttribute('position'));
    this.instanceCount = 0;
  }

  /** So many numbers for each copy. The shader reads them under this name. */
  numbers(name: string, size: number): InstancedBufferAttribute {
    const values = new InstancedBufferAttribute(new Float32Array(this.capacity * size), size);
    values.setUsage(DynamicDrawUsage);
    this.setAttribute(name, values);
    return values;
  }
}
