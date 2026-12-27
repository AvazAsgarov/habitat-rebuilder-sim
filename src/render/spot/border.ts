/** The border that a robot crossed: a bright line on the floor and a clear sheet that stands on it. */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Vec2, Vec3 } from '../../shared/math';
import { BUMPER, BUMPER_PROFILE } from '../../spec/field';

/** Metres. */
const HEIGHT = 0.34;
const LINE = 0.011;
/** Over the tape and the bumper it still has to be seen. */
const LIFT = 0.004;
/** The sheet is there round the spot and gone this far away from it. */
const REACH = 0.85;
/** Straight parts of the border, five of them over the bumper, each with a sheet and a line. */
const MOST_PARTS = 9;
const CORNERS = MOST_PARTS * 2 * 4;

/** The line on the ground, seen from the containers. It climbs over the bumper where it meets it. */
export const overGround = (line: readonly Vec2[]): Vec3[] =>
  line.flatMap(([x, z], i): Vec3[] => {
    const end = line[i + 1]?.[1] ?? z;
    const climb = BUMPER_PROFILE.map(([offset, height]): Vec3 => [
      x,
      height + LIFT,
      BUMPER.centerZ + offset,
    ]);
    return [[x, LIFT, z], ...climb.filter((point) => point[2] > z && point[2] < end)];
  });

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
    const ground = overGround(line);
    for (let part = 0; part + 1 < ground.length; part++) {
      const ends = [ground[part]!, ground[part + 1]!] as const;
      const [[ax, , az], [bx, , bz]] = ends;
      const long = Math.hypot(bx - ax, bz - az);
      // The foot of the bumper goes straight up. There the parts before and behind it are enough.
      if (long === 0) continue;
      for (const [x, y, z] of ends) {
        put(x, y, z, 0);
        put(x, HEIGHT, z, 1);
      }
      const [sx, sz] = [((az - bz) / long) * LINE, ((bx - ax) / long) * LINE];
      for (const [x, y, z] of ends) {
        put(x - sx, y, z - sz, -1);
        put(x + sx, y, z + sz, -1);
      }
    }
    this.mesh.geometry.setDrawRange(0, (i / 4) * 6);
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
