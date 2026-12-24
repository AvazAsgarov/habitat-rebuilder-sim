import { expect, test } from 'vitest';
import { drawsWithoutCard, isStandIn } from './graphics-card';

test('knows the programs that draw without a graphics card', () => {
  for (const name of [
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'llvmpipe (LLVM 15.0.7, 256 bits)',
    'Apple Software Renderer',
  ]) {
    expect(isStandIn(name), name).toBe(true);
  }
  for (const name of [
    'ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Apple M2',
    'WebKit WebGL',
  ]) {
    expect(isStandIn(name), name).toBe(false);
  }
});

test('a browser that keeps the name to itself is not blamed', () => {
  const canvas = (gl: object | null) => ({ getContext: () => gl }) as unknown as HTMLCanvasElement;
  expect(drawsWithoutCard(canvas(null))).toBe(false);
  const quiet = { RENDERER: 1, getExtension: () => null, getParameter: () => 'WebKit WebGL' };
  expect(drawsWithoutCard(canvas(quiet))).toBe(false);
});
