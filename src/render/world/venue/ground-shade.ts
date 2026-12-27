/** Soft shade on the floor under the things of the hall. All of it is one mesh that only darkens. */
import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DstColorFactor,
  Mesh,
  ShaderMaterial,
  ZeroFactor,
} from 'three';
import { MAT_THICKNESS, TEAMS, type Team } from '../../../spec/field';
import { YIELD } from './scenery';

/** Something that stands on the floor, as a rectangle seen from above. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  /** Turned like the thing itself, in radians. */
  readonly turn: number;
  /** Metres from the darkest place to no shade at all. */
  readonly blur: number;
  /** From 0 to 1. */
  readonly strength: number;
  /** The place on the floor of its owner. Both leave the picture together. */
  readonly home: readonly [x: number, z: number];
  /** Under the driver of this team. */
  readonly team?: Team;
}

/** Above the lines that are painted on the floor. */
const HEIGHT = 0.004 - MAT_THICKNESS;
/** Share of the blur, and of the strength that is left there: a curve without a visible edge. */
const RINGS = [
  [0, 1],
  [0.25, 0.78],
  [0.5, 0.42],
  [0.75, 0.13],
  [1, 0],
] as const;
/** Points in each of the four corners. */
const ROUND = 4;

export type GroundShade = Mesh<BufferGeometry, ShaderMaterial>;

/** Leaves out the shade of drivers whose team does not play. */
export function meetTeams(shade: GroundShade, teams: readonly Team[]): void {
  shade.material.uniforms['here']!.value = [1, ...TEAMS.map((team) => +teams.includes(team))];
}

export function buildGroundShade(spots: readonly Spot[]): GroundShade {
  const positions: number[] = [];
  const strengths: number[] = [];
  /** Place of the owner, and 0 for everybody or the number of a team. */
  const homes: number[] = [];
  const indices: number[] = [];
  for (const { x, z, width, depth, turn, blur, strength, home, team } of spots) {
    const first = positions.length / 3;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const add = (a: number, b: number, dark: number): void => {
      positions.push(x + a * cos + b * sin, HEIGHT, z + b * cos - a * sin);
      strengths.push(dark);
      homes.push(...home, team ? TEAMS.indexOf(team) + 1 : 0);
    };
    add(0, 0, strength);
    const around = 4 * ROUND;
    for (const [out, left] of RINGS) {
      for (let k = 0; k < around; k++) {
        const quarter = Math.floor(k / ROUND);
        const angle = ((quarter + (k % ROUND) / (ROUND - 1)) * Math.PI) / 2;
        const [a, b] = [Math.cos(angle), Math.sin(angle)];
        const side = quarter === 0 || quarter === 3 ? 1 : -1;
        const front = quarter < 2 ? 1 : -1;
        add(
          (side * width) / 2 + a * out * blur,
          (front * depth) / 2 + b * out * blur,
          strength * left,
        );
      }
    }
    for (let k = 0; k < around; k++) {
      const next = (k + 1) % around;
      indices.push(first, first + 1 + next, first + 1 + k);
      for (let ring = 0; ring + 1 < RINGS.length; ring++) {
        const [a, b] = [first + 1 + ring * around + k, first + 1 + ring * around + next];
        indices.push(a, b, b + around, a, b + around, a + around);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('strength', new BufferAttribute(new Float32Array(strengths), 1));
  geometry.setAttribute('home', new BufferAttribute(new Float32Array(homes), 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const material = new ShaderMaterial({
    uniforms: { here: { value: [1, 1, 1] } },
    transparent: true,
    depthWrite: false,
    side: 2,
    blending: CustomBlending,
    blendSrc: DstColorFactor,
    blendDst: ZeroFactor,
    vertexShader: /* glsl */ `
      attribute float strength;
      attribute vec3 home;
      uniform float here[ 3 ];
      varying float vStrength;
      ${YIELD}
      void main() {
        vStrength = strength * here[ int( home.z ) ] * freeAt( home.xy );
        gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
      }`,
    // The shade of a warm floor is not quite grey.
    fragmentShader: /* glsl */ `
      varying float vStrength;
      void main() { gl_FragColor = vec4( 1.0 - vStrength * vec3( 0.86, 0.9, 0.94 ), 1.0 ); }`,
  });
  return new Mesh(geometry, material);
}
