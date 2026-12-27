/**
 * Puts light on what the referee looked at, and lets everything else step back: a dark veil lies over
 * the picture, the things that touch are drawn on top of it, each with a line round its outline, and
 * a ring marks the spot itself. The outline also shows through whatever stands in front.
 */
import {
  AddEquation,
  AdditiveBlending,
  BufferGeometry,
  Camera,
  Color,
  CustomBlending,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  type Material,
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
import { LAYERS } from '../layers';

/** Drawn after every solid thing, and what is lit after that. */
export const ORDER = { veil: 90, lit: 91, solid: 0 } as const;
/** What fades out comes so much later: after the floor and the hall, which have to shine through it. */
const FADES_LATER = 50;
/**
 * For a material that is see-through and still drawn among the solid things: the veil, because what
 * is lit has to come after it, and what fades out, because the veil has to come after it.
 */
export const SEE_THROUGH = {
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: SrcAlphaFactor,
  blendDst: OneMinusSrcAlphaFactor,
  // The canvas stays solid, or the page behind it would shine through.
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
} as const;
/** The channel of the mask: red for the first things, green for the second ones. */
const CHANNEL = { first: new Vector2(1, 0), second: new Vector2(0, 1) } as const;
export type Role = keyof typeof CHANNEL;

/** Seconds until the light is on, and until it is off again. */
const FADE = { on: 0.22, off: 0.3 } as const;
/** Seconds in which the ring closes round the spot. */
const CLOSING = 0.4;
/** Half the size of the ring, as a share of the height of the picture, and its limits in pixels. */
const RING = { share: 0.032, least: 15, most: 34 } as const;
const MOST_SPOTS = 6;
const HINT = 1e-6;

/** Marks a mesh as lit, or puts it back among the others. */
export function setLit(mesh: Mesh, role: Role | null): void {
  const isFading = (mesh.material as Material).blending === CustomBlending;
  mesh.renderOrder = (role ? ORDER.lit : ORDER.solid) + (isFading ? FADES_LATER : 0);
  mesh.layers.set(0);
  mesh.userData.role = role;
  if (role) mesh.layers.enable(LAYERS.lit);
}

export class SpotLight {
  /** Belongs into the scene of the match. */
  readonly group = new Group();
  private readonly veil: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Paints everything flat in the channel of its role. */
  private readonly flatPaint: ShaderMaterial;
  /** Where the lit things are in the picture. Its smaller copies tell where an outline may be. */
  private readonly mask = new WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    samples: 4,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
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
        ...SEE_THROUGH,
      }),
    );
    this.veil.renderOrder = ORDER.veil;
    this.veil.frustumCulled = false;
    this.group.add(this.veil);
    const channel = { value: new Vector2() };
    this.flatPaint = new ShaderMaterial({
      uniforms: { channel },
      vertexShader: MASK_VERTEX,
      fragmentShader:
        'uniform vec2 channel; varying float vShare; void main() { gl_FragColor = vec4( channel * vShare, 0.0, 1.0 ); }',
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.flatPaint.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
      const { material, userData } = object as Mesh;
      channel.value.copy(CHANNEL[userData.role as Role]);
      channel.value.multiplyScalar((material as Material).opacity);
      this.flatPaint.uniformsNeedUpdate = true;
    };
    this.paper = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: {
          mask: { value: this.mask.texture },
          size: { value: new Vector2(1, 1) },
          texel: { value: new Vector2(1, 1) },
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
    // A line is wide and soft enough for a mask without the extra pixels of a sharp screen.
    const [wide, high] = [width, height].map((length) =>
      Math.max(1, Math.round(length * Math.min(1, ratio))),
    );
    this.mask.setSize(wide!, high!);
    this.paper.material.uniforms.texel!.value.set(1 / wide!, 1 / high!);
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
    this.flatPaint.dispose();
  }

  /** Whole outlines, also of what stands behind something else. */
  private drawMask(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    const layers = camera.layers.mask;
    renderer.getClearColor(clearColor);
    const clearAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.mask);
    camera.layers.set(LAYERS.lit);
    scene.overrideMaterial = this.flatPaint;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.mask = layers;
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearColor, clearAlpha);
  }

  private placeSpots(camera: PerspectiveCamera): void {
    const { width, height } = this;
    const screen = new Screen(camera, width, height);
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
    this.mesh = new InstancedMesh(withOwnDents(source.geometry), source.material, source.count);
    this.mesh.count = 0;
    this.mesh.visible = false;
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
    for (const [name, dents] of dentsOf(source.geometry)) {
      const own = mesh.geometry.getAttribute(name) as InstancedBufferAttribute;
      indexes.forEach((from, to) => own.copyAt(to, dents, from));
      own.needsUpdate = true;
    }
    mesh.count = indexes.length;
    mesh.visible = indexes.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    const { geometry } = this.mesh;
    if (geometry !== this.source.geometry) geometry.dispose();
    this.mesh.dispose();
  }
}

/** What a shape knows about each of its copies: where the foam of a piece is pressed in. */
const dentsOf = ({ attributes }: BufferGeometry): [string, InstancedBufferAttribute][] =>
  Object.entries(attributes).flatMap(([name, values]) =>
    values instanceof InstancedBufferAttribute ? [[name, values]] : [],
  );

/**
 * The same shape, with room for other dents. A copy in the light has another number than its
 * original. With the dents of the wrong piece the dark original would show through it.
 */
function withOwnDents(shape: BufferGeometry): BufferGeometry {
  const dents = dentsOf(shape);
  if (dents.length === 0) return shape;
  const own = new BufferGeometry().setIndex(shape.getIndex());
  for (const [name, values] of Object.entries(shape.attributes)) own.setAttribute(name, values);
  for (const [name, values] of dents) own.setAttribute(name, values.clone());
  return own;
}

const matrix = new Matrix4();
const color = new Color();

/**
 * Copies of one mesh have colours of their own, which must not get into the mask. Of the colour only
 * its fourth number counts: it is 1, or less where a thing fades out. There its outline fades, too.
 */
const MASK_VERTEX = /* glsl */ `
  attribute vec4 color;
  varying float vShare;
  void main() {
    vShare = color.a;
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
  uniform vec2 texel;
  uniform float pixel;
  uniform float strength;
  uniform vec4 spots[ SPOTS ];
  uniform vec3 first;
  uniform vec3 second;
  varying vec2 vAt;
  vec2 maskAt( vec2 at ) {
    return textureLod( mask, at, 0.0 ).rg;
  }
  /** In a small copy of the mask: is every pixel around here alike? Most of the picture ends here. */
  bool isFarFromLines() {
    vec2 a = textureLod( mask, vAt + vec2( 4.0, 4.0 ) * texel, 3.0 ).rg;
    vec2 b = textureLod( mask, vAt + vec2( - 4.0, 4.0 ) * texel, 3.0 ).rg;
    vec2 c = textureLod( mask, vAt + vec2( 4.0, - 4.0 ) * texel, 3.0 ).rg;
    vec2 d = textureLod( mask, vAt + vec2( - 4.0, - 4.0 ) * texel, 3.0 ).rg;
    vec2 low = min( min( a, b ), min( c, d ) );
    vec2 high = max( max( a, b ), max( c, d ) );
    return all( lessThan( min( high, 1.0 - low ), vec2( 0.0005 ) ) );
  }
  vec2 lines() {
    if ( isFarFromLines() ) return vec2( 0.0 );
    vec2 near = vec2( 0.0 );
    vec2 wide = 2.4 * pixel / size;
    for ( int i = 0; i < 12; i ++ ) {
      float angle = float( i ) * 0.5235988;
      vec2 way = vec2( cos( angle ), sin( angle ) ) * wide;
      near = max( near, maskAt( vAt + way ) );
      near = max( near, maskAt( vAt + 0.5 * way ) );
    }
    return max( near - maskAt( vAt ), 0.0 );
  }
  void main() {
    vec2 line = lines();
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
