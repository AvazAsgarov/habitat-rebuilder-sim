/**
 * Adds up several exposures of one picture, as a real camera does while its shutter is open. Fast
 * things get a soft trail, things out of focus get soft, and every edge gets smooth.
 */
const CORNERS = `#version 300 es
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Light adds up, the numbers of a picture do not: so go from numbers to light first. */
const ADD = `#version 300 es
precision highp float;
uniform sampler2D exposure;
uniform float share;
in vec2 at;
out vec4 light;
void main() {
  vec3 c = texture(exposure, at).rgb;
  light = vec4(mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)) * share, share);
}`;

const DEVELOP = `#version 300 es
precision highp float;
uniform sampler2D sum;
uniform float vignette;
in vec2 at;
out vec4 color;
// Interleaved gradient noise: hides the steps in a smooth wall, too fine to see.
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec3 light = texture(sum, at).rgb;
  vec2 off = (at - 0.5) * vec2(1.0, 0.8);
  light *= 1.0 - vignette * smoothstep(0.18, 0.62, length(off));
  vec3 c = mix(light * 12.92, 1.055 * pow(light, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, light));
  color = vec4(c + (noise(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

export class Lens {
  private readonly gl: WebGL2RenderingContext;
  private readonly add: WebGLProgram;
  private readonly develop: WebGLProgram;
  private readonly exposure: WebGLTexture;
  private readonly sum: WebGLTexture;
  private readonly film: WebGLFramebuffer;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true });
    if (!gl?.getExtension('EXT_color_buffer_float')) throw new Error('No WebGL for the lens');
    this.gl = gl;
    this.add = this.program(ADD);
    this.develop = this.program(DEVELOP);
    this.exposure = this.texture();
    this.sum = this.texture();
    const { width, height } = canvas;
    gl.bindTexture(gl.TEXTURE_2D, this.sum);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    this.film = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.film);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sum, 0);
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }

  open(): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.film);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** One exposure; the shares of a picture add up to 1. */
  expose(picture: HTMLCanvasElement, share: number): void {
    const { gl, add } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.film);
    gl.useProgram(add);
    gl.bindTexture(gl.TEXTURE_2D, this.exposure);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.uniform1f(gl.getUniformLocation(add, 'share'), share);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.draw();
    gl.disable(gl.BLEND);
  }

  close(vignette: number): void {
    const { gl, develop } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(develop);
    gl.bindTexture(gl.TEXTURE_2D, this.sum);
    gl.uniform1f(gl.getUniformLocation(develop, 'vignette'), vignette);
    this.draw();
  }

  /** Waits until the graphics card has finished, so that other programs get their turn too. */
  settle(): void {
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  private draw(): void {
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  private texture(): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private program(pixels: string): WebGLProgram {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, CORNERS],
      [gl.FRAGMENT_SHADER, pixels],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'The lens does not work');
    }
    return program;
  }
}
