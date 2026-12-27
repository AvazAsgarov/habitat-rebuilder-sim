/**
 * Draws the surface textures on the graphics card when the page starts, so the game needs no
 * picture files. Every texture repeats without a visible join.
 */
import {
  ClampToEdgeWrapping,
  FloatType,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RepeatWrapping,
  Scene,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { portions } from '../breathe';
import { NOISE } from './noise.glsl';

export interface Recipe {
  readonly width: number;
  readonly height?: number;
  /** Real size in metres of one repeat, for true slopes. */
  readonly size: readonly [number, number];
  /**
   * GLSL that defines `float relief( vec2 p )`, the height in metres at p metres, and
   * `vec2 tone( vec2 p )`: brightness 0-1 and roughness (0.5 leaves it alone).
   */
  readonly glsl: string;
  /** Do not repeat: the edge pixels go on for ever. */
  readonly once?: boolean;
}

const VERTEX = /* glsl */ `
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

/** First pass: height and tone as the recipe says. */
const recipeShader = ({ size, glsl }: Recipe): string => /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 result;
const vec2 SIZE = vec2( ${size[0].toFixed(6)}, ${size[1].toFixed(6)} );
${NOISE}
${glsl}
void main() {
  vec2 p = vUv * SIZE;
  result = vec4( relief( p ), tone( p ), 1.0 );
}`;

/** Second pass, the same for all: slopes from neighbouring heights. */
const SLOPE_SHADER = /* glsl */ `
precision highp float;
uniform sampler2D source;
uniform vec2 size;
out vec4 result;
float height( ivec2 at, ivec2 count ) { return texelFetch( source, ( at + count ) % count, 0 ).r; }
void main() {
  ivec2 count = textureSize( source, 0 );
  ivec2 at = ivec2( gl_FragCoord.xy );
  vec2 pixel = size / vec2( count );
  float dx = height( at + ivec2( 1, 0 ), count ) - height( at - ivec2( 1, 0 ), count );
  float dy = height( at + ivec2( 0, 1 ), count ) - height( at - ivec2( 0, 1 ), count );
  vec2 slope = - vec2( dx, dy ) / ( 2.0 * pixel );
  result = vec4( clamp( slope * 0.5 + 0.5, 0.0, 1.0 ), texelFetch( source, at, 0 ).gb );
}`;

const pass = (fragmentShader: string): RawShaderMaterial =>
  new RawShaderMaterial({
    glslVersion: GLSL3,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader,
  });

export class Baker {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly made: { target: WebGLRenderTarget; recipe: Recipe }[] = [];

  constructor(private readonly renderer: WebGLRenderer) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** Reserves a texture; `draw` fills all of them. */
  add(recipe: Recipe): Texture {
    const wrap = recipe.once ? ClampToEdgeWrapping : RepeatWrapping;
    const target = new WebGLRenderTarget(recipe.width, recipe.height ?? recipe.width, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      wrapS: wrap,
      wrapT: wrap,
    });
    this.made.push({ target, recipe });
    return target.texture;
  }

  /**
   * Draws every texture, in portions; again after the graphics card was lost, because they live only
   * there.
   */
  async draw(): Promise<void> {
    const { renderer, scene, camera, quad } = this;
    const slope = pass(SLOPE_SHADER);
    slope.uniforms = { source: { value: null }, size: { value: new Vector2() } };
    const materials = this.made.map(({ recipe }) => pass(recipeShader(recipe)));
    const rest = portions();
    // Hand all programs over before the first is needed, so that the driver can translate them side
    // by side. Until it has done so, the page is free for other things.
    const translated: Promise<unknown>[] = [];
    for (const material of [...materials, slope]) {
      quad.material = material;
      translated.push(renderer.compileAsync(scene, camera));
      await rest();
    }
    await Promise.all(translated);
    for (const [i, { target, recipe }] of this.made.entries()) {
      const heights = new WebGLRenderTarget(target.width, target.height, {
        depthBuffer: false,
        type: FloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
      });
      quad.material = materials[i]!;
      renderer.setRenderTarget(heights);
      renderer.render(scene, camera);
      slope.uniforms.source!.value = heights.texture;
      (slope.uniforms.size!.value as Vector2).set(...recipe.size);
      quad.material = slope;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      heights.dispose();
      // Somebody else may draw a picture in between.
      renderer.setRenderTarget(null);
      await rest();
    }
    for (const material of [...materials, slope]) material.dispose();
  }

  /** three.js sets this only once for a texture it draws into, so it is changed by hand. */
  setAnisotropy(value: number): void {
    const { renderer } = this;
    const gl = renderer.getContext();
    const extension = gl.getExtension('EXT_texture_filter_anisotropic');
    for (const { target, recipe } of this.made) {
      const { texture } = target;
      if (recipe.once || texture.anisotropy === value) continue;
      texture.anisotropy = value;
      const stored = renderer.properties.get(texture) as { __webglTexture?: WebGLTexture };
      if (!extension || !stored.__webglTexture) continue;
      renderer.state.bindTexture(gl.TEXTURE_2D, stored.__webglTexture);
      const most = renderer.capabilities.getMaxAnisotropy();
      gl.texParameterf(gl.TEXTURE_2D, extension.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(value, most));
    }
  }

  dispose(): void {
    for (const { target } of this.made) target.dispose();
    this.made.length = 0;
    this.quad.geometry.dispose();
  }
}
