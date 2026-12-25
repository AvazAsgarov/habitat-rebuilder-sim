/**
 * The border that a robot crossed: a bright line on the floor and a clear sheet that stands on it. A
 * thin line goes from the part that is over it down to the floor, because the frame hangs above it.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Vec2, Vec3 } from '../../shared/math';

/** Metres. */
const HEIGHT = 0.34;
const LINE = 0.011;
/** Over the tape and the bumper it still has to be seen. */
const FLOOR = 0.004;
/** The sheet is there round the spot and gone this far away from it. */
const REACH = 0.85;
/** Half the width of the line that goes down, in metres. */
const THIN = 0.0016;
/** Three parts of the border, each with a sheet and a line. The line down is a cross, seen from above. */
const CORNERS = (3 * 2 + 2) * 4;

export class Border {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    const geometry = new BufferGeometry();
    const index = Array.from({ length: CORNERS / 4 }, (_, i) =>
      [0, 1, 2, 2, 1, 3].map((corner) => 4 * i + corner),
    ).flat();
    geometry.setIndex(index);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(CORNERS * 3), 3));
    geometry.setAttribute('up', new BufferAttribute(new Float32Array(CORNERS), 1));
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        defines: { REACH: REACH.toFixed(3) },
        uniforms: { spot: { value: new Vector3() }, strength: { value: 0 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.renderOrder = 34;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  show(line: readonly Vec2[] | null, spot: Vec3 | null): void {
    this.mesh.visible = line !== null && spot !== null;
    if (!line || !spot) return;
    this.mesh.material.uniforms.spot!.value.set(...spot);
    const position = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    const up = this.mesh.geometry.getAttribute('up') as BufferAttribute;
    let i = 0;
    const put = (x: number, y: number, z: number, high: number): void => {
      position.setXYZ(i, x, y, z);
      up.setX(i++, high);
    };
    for (let part = 0; part + 1 < line.length; part++) {
      const [[ax, az], [bx, bz]] = [line[part]!, line[part + 1]!];
      for (const [x, z] of [line[part]!, line[part + 1]!]) {
        put(x, FLOOR, z, 0);
        put(x, HEIGHT, z, 1);
      }
      const long = Math.hypot(bx - ax, bz - az);
      const [sx, sz] = [((az - bz) / long) * LINE, ((bx - ax) / long) * LINE];
      for (const [x, z] of [line[part]!, line[part + 1]!]) {
        put(x - sx, FLOOR, z - sz, -1);
        put(x + sx, FLOOR, z + sz, -1);
      }
    }
    const [x, y, z] = spot;
    for (const [wide, deep] of [
      [THIN, 0],
      [0, THIN],
    ] as const) {
      for (const side of [-1, 1]) {
        put(x + side * wide, 0, z + side * deep, -1);
        put(x + side * wide, y, z + side * deep, -1);
      }
    }
    position.needsUpdate = up.needsUpdate = true;
  }

  set strength(value: number) {
    this.mesh.material.uniforms.strength!.value = value;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  attribute float up;
  varying float vUp;
  varying vec3 vAt;
  void main() {
    vUp = up;
    vAt = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4( vAt, 1.0 );
  }`;

const FRAGMENT = /* glsl */ `
  uniform float strength;
  uniform vec3 spot;
  varying float vUp;
  varying vec3 vAt;
  void main() {
    float cover = vUp < 0.0 ? 1.0 : 0.42 * ( 1.0 - vUp ) + 0.04;
    cover *= 1.0 - smoothstep( 0.4 * REACH, REACH, distance( vAt.xz, spot.xz ) );
    gl_FragColor = vec4( 1.0, 0.82, 0.24, cover * strength );
  }`;
