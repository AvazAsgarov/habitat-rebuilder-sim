/** Finds out whether the graphics card draws the picture, or a slow stand-in on the processor. */

/** Programs that take over when the browser cannot use a graphics card. */
const STAND_INS = /swiftshader|llvmpipe|softpipe|basic render|software/i;

export const isStandIn = (name: string): boolean => STAND_INS.test(name);

/** Asks the canvas that the picture is already drawn on. When in doubt there is a graphics card. */
export function drawsWithoutCard(canvas: HTMLCanvasElement): boolean {
  const gl = canvas.getContext('webgl2');
  if (!gl) return false;
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  return isStandIn(String(gl.getParameter(names?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)));
}
