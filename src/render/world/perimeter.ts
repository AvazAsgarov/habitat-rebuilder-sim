/** The wall around the field: clear sheets between black aluminium rails, three per side. */
import {
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type Texture,
} from 'three';
import { fromAxisAngle } from '../../shared/math';
import { FIELD_SIZE, MAT_THICKNESS, WALL_HEIGHT, WALL_THICKNESS } from '../../spec/field';
import { BLACK_PART, BLACK_RAIL, STEEL } from '../shade/palette';
import { Sculpt } from '../shade/sculpt';
import { surfaceMaterial } from '../shade/surface';
import type { Steps } from '../steps';

const PANELS = 3;
const RAIL = 0.0254;
const SHEET = 0.0032;
const POST = 0.032;

export interface Perimeter {
  readonly frame: Mesh;
  readonly sheets: Mesh;
  setEnvironment(environment: Texture): void;
}

export function* buildPerimeter(): Steps<Perimeter> {
  const length = FIELD_SIZE + 2 * WALL_THICKNESS;
  const middle = FIELD_SIZE / 2 + WALL_THICKNESS / 2;
  const floor = -MAT_THICKNESS;
  const frame = new Sculpt();
  const sheets = new Sculpt();

  for (let side = 0; side < 4; side++) {
    yield;
    // Seen from outside: x along the wall, z out of the field.
    frame.within([0, 0, 0], fromAxisAngle([0, 1, 0], (side * Math.PI) / 2), () => {
      frame.finish(BLACK_RAIL);
      frame.box([length, RAIL, WALL_THICKNESS], [0, WALL_HEIGHT - RAIL / 2, middle], 0.003);
      frame.box([length, RAIL, WALL_THICKNESS], [0, floor + RAIL / 2, middle], 0.003);
      // A groove along the outside of both rails.
      frame.finish(BLACK_PART);
      const upright = (x: number, width: number): void => {
        frame.finish(BLACK_RAIL);
        frame.box(
          [width, WALL_HEIGHT - floor - 2 * RAIL, WALL_THICKNESS * 0.8],
          [x, (WALL_HEIGHT + floor) / 2, middle],
          0.0025,
        );
        frame.finish(STEEL);
        for (const y of [WALL_HEIGHT - RAIL / 2, floor + RAIL / 2]) {
          for (const dx of [-0.045, 0.045]) {
            frame.cylinder(
              0.0055,
              0.004,
              [x + dx, y, middle + WALL_THICKNESS / 2 + 0.001],
              'z',
              10,
            );
          }
        }
      };
      for (let i = 1; i < PANELS; i++) upright(-length / 2 + (i * length) / PANELS, POST);
      frame.finish(BLACK_PART);
      // Corner block that joins this wall to the next one.
      frame.box(
        [WALL_THICKNESS + 0.012, WALL_HEIGHT - floor + 0.004, WALL_THICKNESS + 0.012],
        [middle, (WALL_HEIGHT + floor) / 2, middle],
        0.004,
      );
    });
    sheets.within([0, 0, 0], fromAxisAngle([0, 1, 0], (side * Math.PI) / 2), () => {
      const width = length / PANELS - POST;
      for (let i = 0; i < PANELS; i++) {
        sheets.sheet(
          [-length / 2 + (i * length) / PANELS + POST / 2, floor + RAIL, middle + SHEET / 2],
          [width, 0, 0],
          [0, WALL_HEIGHT - floor - 2 * RAIL, 0],
        );
      }
    });
  }

  yield;
  const frameMesh = new Mesh(
    frame.build(),
    surfaceMaterial({ vertexColors: true, roughness: 1, metalness: 1 }, { perVertex: true }),
  );
  // The shadow of the rails never changes, so it is baked into the ground (see FLOOR_SHADE).
  frameMesh.receiveShadow = true;
  frameMesh.renderOrder = 4;

  const clear = new ShaderMaterial({
    uniforms: { environment: { value: null } },
    transparent: true,
    depthWrite: false,
    side: 2,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalWorld;
      varying vec2 vUv;
      void main() {
        vec4 world = modelMatrix * vec4( position, 1.0 );
        vWorld = world.xyz;
        vNormalWorld = normal;
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform samplerCube environment;
      varying vec3 vWorld;
      varying vec3 vNormalWorld;
      varying vec2 vUv;
      #include <common>
      void main() {
        vec3 view = normalize( cameraPosition - vWorld );
        vec3 n = normalize( vNormalWorld );
        n *= sign( dot( n, view ) );
        float away = 1.0 - saturate( dot( n, view ) );
        float grazing = pow2( pow2( away ) ) * away;
        // Both faces of the sheet reflect.
        float mirror = min( 0.12 + 0.9 * grazing, 0.8 );
        vec3 reflected = textureLod( environment, reflect( - view, n ), 0.6 ).rgb;
        // Light collects in the cut edges and a little haze lies on the sheet.
        vec2 edge = min( vUv, 1.0 - vUv ) * vec2( 1.16, 0.26 );
        float haze = 0.05 + 0.10 * exp( - min( edge.x, edge.y ) / 0.004 );
        gl_FragColor = vec4( reflected, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4( gl_FragColor.rgb * mirror + vec3( 0.86, 0.90, 0.92 ) * haze, mirror + haze * 0.9 );
      }`,
  });
  const sheetMesh = new Mesh(sheets.build(), clear);
  sheetMesh.renderOrder = 20;
  return {
    frame: frameMesh,
    sheets: sheetMesh,
    setEnvironment: (environment) => {
      clear.uniforms.environment!.value = environment;
    },
  };
}
