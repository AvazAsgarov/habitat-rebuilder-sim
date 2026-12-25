/**
 * Puts light on what the referee looked at, and lets everything else step back: a dark veil lies over
 * the picture, the things that touch are drawn on top of it, each with a line round its outline, and
 * a ring marks the spot itself. The outline also shows through whatever stands in front.
 */
import {
  AddEquation,
  AdditiveBlending,
  Camera,
  Color,
  CustomBlending,
  Group,
  InstancedMesh,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
  ZeroFactor,
} from 'three';
import { clamp, type Vec3 } from '../../shared/math';
import { Screen } from '../effects/screen';

/** Drawn after every solid thing, and what is lit after that. */
export const ORDER = { veil: 90, lit: 91, solid: 0 } as const;
/** Layers of the camera for the two outlines. Everything is in layer 0 as well. */
const LAYER = { first: 1, second: 2 } as const;
export type Role = keyof typeof LAYER;

/** Seconds until the light is on, and until it is off again. */
const FADE = { on: 0.22, off: 0.3 } as const;
/** Seconds in which the ring closes round the spot. */
const CLOSING = 0.4;
/** Half the size of the ring, as a share of the height of the picture, and its limits in pixels. */
const RING = { share: 0.032, least: 15, most: 34 } as const;
export const MOST_SPOTS = 6;
const HINT = 1e-6;

/** Marks a mesh as lit, or puts it back among the others. */
export function setLit(mesh: Mesh, role: Role | null): void {
  mesh.renderOrder = role ? ORDER.lit : ORDER.solid;
  mesh.layers.set(0);
  if (role) mesh.layers.enable(LAYER[role]);
}

export class SpotLight {
  /** Belongs into the scene of the match. */
  readonly group = new Group();
  private readonly veil: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly masks: Record<Role, ShaderMaterial>;
  /** Red where the first things are in the picture, green where the second ones are. */
  private readonly mask = new WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 });
  private readonly paper: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly screen = new Scene();
  private readonly flat = new Camera();
  private readonly spots = Array.from({ length: MOST_SPOTS }, () => new Vector4());
  private spotPlaces: readonly Vec3[] = [];
  private strength = 0;
  private isOn = false;
  private age = 0;
  private width = 1;
  private height = 1;

  constructor(private readonly isCalm: () => boolean) {
    this.veil = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { strength: { value: 0 } },
        vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: VEIL,
        depthTest: false,
        depthWrite: false,
        // Among the solid things, because what is lit has to come after it.
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        // The canvas stays solid, or the page behind it would shine through.
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      }),
    );
    this.veil.renderOrder = ORDER.veil;
    this.veil.frustumCulled = false;
    this.group.add(this.veil);
    const flat = (color: string): ShaderMaterial =>
      new ShaderMaterial({
        vertexShader: MASK_VERTEX,
        fragmentShader: `void main() { gl_FragColor = vec4( ${color}, 1.0 ); }`,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      });
    this.masks = { first: flat('1.0, 0.0, 0.0'), second: flat('0.0, 1.0, 0.0') };
    this.paper = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: {
          mask: { value: this.mask.texture },
          size: { value: new Vector2(1, 1) },
          pixel: { value: 1 },
          strength: { value: 0 },
          spots: { value: this.spots },
          first: { value: COLOR.loss },
          second: { value: COLOR.other },
        },
        defines: { SPOTS: MOST_SPOTS },
        vertexShader: PAPER_VERTEX,
        fragmentShader: PAPER,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.paper.frustumCulled = false;
    this.screen.add(this.paper);
  }

  /** Something is lit, as long as the light has not gone out completely. */
  get isSeen(): boolean {
    return this.strength > 0;
  }

  /** From 0 to 1. */
  get power(): number {
    return this.strength;
  }

  /** A gain is green. A loss is yellow, like the card of a referee. */
  turnOn(spots: readonly Vec3[], isGain: boolean): void {
    this.paper.material.uniforms.first!.value = isGain ? COLOR.gain : COLOR.loss;
    this.spotPlaces = spots.slice(0, MOST_SPOTS);
    if (!this.isOn) this.age = 0;
    this.isOn = true;
  }

  turnOff(): void {
    this.isOn = false;
  }

  /** So little light that nobody sees it, but everything has to be drawn. Ends with `goOut`. */
  hint(): void {
    this.strength = HINT;
    this.veil.visible = true;
    this.veil.material.uniforms.strength!.value = HINT;
  }

  /** At once, as for another scene. */
  goOut(): void {
    this.isOn = this.veil.visible = false;
    this.strength = 0;
  }

  /** In CSS pixels, and how many real ones each of them has. */
  resize(width: number, height: number, ratio: number): void {
    [this.width, this.height] = [width, height];
    this.mask.setSize(
      Math.max(1, Math.round(width * ratio)),
      Math.max(1, Math.round(height * ratio)),
    );
    const { size, pixel } = this.paper.material.uniforms;
    size!.value.set(width * ratio, height * ratio);
    pixel!.value = ratio * clamp(height / 800, 0.8, 1.6);
  }

  update(seconds: number): void {
    this.age += seconds;
    const step = this.isOn ? seconds / FADE.on : -seconds / FADE.off;
    this.strength = clamp(this.strength + step, 0, 1);
    this.veil.visible = this.strength > 0;
    this.veil.material.uniforms.strength!.value = this.strength;
  }

  /** On top of the picture that was just drawn. */
  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    if (this.strength === 0) return;
    this.drawMask(renderer, scene, camera);
    const { strength } = this.paper.material.uniforms;
    strength!.value = this.strength;
    this.placeSpots(camera);
    renderer.autoClear = false;
    renderer.render(this.screen, this.flat);
    renderer.autoClear = true;
  }

  dispose(): void {
    this.mask.dispose();
    for (const mesh of [this.veil, this.paper]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.masks.first.dispose();
    this.masks.second.dispose();
  }

  /** Whole outlines, also of what stands behind something else. */
  private drawMask(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    const layers = camera.layers.mask;
    renderer.getClearColor(clearColor);
    const clearAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.mask);
    for (const role of ['first', 'second'] as const) {
      camera.layers.set(LAYER[role]);
      scene.overrideMaterial = this.masks[role];
      renderer.render(scene, camera);
      renderer.autoClear = false;
    }
    renderer.autoClear = true;
    scene.overrideMaterial = null;
    camera.layers.mask = layers;
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearColor, clearAlpha);
  }

  private placeSpots(camera: PerspectiveCamera): void {
    const { width, height } = this;
    const screen = new Screen(camera, width, height, false);
    const radius = clamp(RING.share * height, RING.least, RING.most);
    const closing = this.isCalm() ? 1 : clamp(this.age / CLOSING, 0, 1);
    const wide = 1 + 2.2 * (1 - closing) ** 3;
    this.spots.forEach((spot, i) => {
      const at = this.spotPlaces[i];
      const place = at && screen.find(at);
      if (place?.isSeen) spot.set(place.x / width, 1 - place.y / height, radius / height, wide);
      else spot.set(0, 0, 0, 0);
    });
  }
}

const clearColor = new Color();

/** A colour that goes to the screen as it is. */
const shown = (hex: number): Color => new Color().setHex(hex, LinearSRGBColorSpace);
const COLOR = { loss: shown(0xffd23d), gain: shown(0x5fe08a), other: shown(0xffffff) } as const;

/** Copies of some instances of a mesh, drawn once more in the light. */
export class LitCopies {
  readonly mesh: InstancedMesh;

  constructor(
    private readonly source: InstancedMesh,
    role: Role,
  ) {
    this.mesh = new InstancedMesh(source.geometry, source.material, source.count);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    // The original throws the shadow already.
    this.mesh.castShadow = false;
    setLit(this.mesh, role);
  }

  show(indexes: readonly number[]): void {
    const { mesh, source } = this;
    indexes.forEach((from, to) => {
      source.getMatrixAt(from, matrix);
      mesh.setMatrixAt(to, matrix);
      source.getColorAt(from, color);
      mesh.setColorAt(to, color);
    });
    mesh.count = indexes.length;
    mesh.visible = indexes.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
  }
}

const matrix = new Matrix4();
const color = new Color();

/** Copies of one mesh have colours of their own, which must not get into the mask. */
const MASK_VERTEX = /* glsl */ `
  void main() {
    #include <begin_vertex>
    #include <project_vertex>
  }`;

const VEIL = /* glsl */ `
  uniform float strength;
  void main() {
    gl_FragColor = vec4( 0.055, 0.075, 0.09, 0.62 * strength );
  }`;

const PAPER_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vAt = position.xy * 0.5 + 0.5;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }`;

const PAPER = /* glsl */ `
  uniform sampler2D mask;
  uniform vec2 size;
  uniform float pixel;
  uniform float strength;
  uniform vec4 spots[ SPOTS ];
  uniform vec3 first;
  uniform vec3 second;
  varying vec2 vAt;
  void main() {
    vec2 here = texture2D( mask, vAt ).rg;
    vec2 near = vec2( 0.0 );
    vec2 wide = 2.4 * pixel / size;
    for ( int i = 0; i < 12; i ++ ) {
      float angle = float( i ) * 0.5235988;
      vec2 way = vec2( cos( angle ), sin( angle ) ) * wide;
      near = max( near, texture2D( mask, vAt + way ).rg );
      near = max( near, texture2D( mask, vAt + 0.5 * way ).rg );
    }
    vec2 line = near * ( 1.0 - here );
    vec4 color = vec4( second, line.g );
    color = mix( color, vec4( first, 1.0 ), line.r );
    color.a = max( line.r, line.g );
    vec2 at = vAt * size;
    for ( int i = 0; i < SPOTS; i ++ ) {
      vec4 spot = spots[ i ];
      if ( spot.z <= 0.0 ) continue;
      float radius = spot.z * size.y * spot.w;
      float d = abs( length( at - spot.xy * size ) - radius );
      float ring = 1.0 - smoothstep( 1.6 * pixel, 2.6 * pixel, d );
      float dark = 0.75 * ( 1.0 - smoothstep( 2.6 * pixel, 4.4 * pixel, d ) );
      color = mix( color, vec4( 0.05, 0.065, 0.08, 1.0 ), dark * ( 1.0 - ring ) );
      color = mix( color, vec4( first, 1.0 ), ring );
    }
    if ( color.a < 0.004 ) discard;
    gl_FragColor = vec4( color.rgb, color.a * strength );
  }`;
