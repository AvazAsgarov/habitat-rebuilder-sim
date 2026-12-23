# Physics notes

Why the simulator uses the engine it uses, the settings that made it work, and every place where it differs from reality on purpose. Measured on 2026-12-24 with throwaway test scripts on an Intel Core Ultra 7 255U laptop with integrated graphics.

## Engine: Jolt

[jolt-physics](https://www.npmjs.com/package/jolt-physics) 1.1.2, MIT licence, single-threaded WebAssembly, running in a Web Worker.

| Test | Jolt | MuJoCo 4.2.0 | Rapier 0.21.0 |
|---|---|---|---|
| Block + block + cone still standing after 10 s, 60 random stacks | 60/60 | 60/60 | 60/60, but 0/60 with convex hulls |
| Pick up, carry and stack by friction alone, 40 random trials with a sensible claw | 40/40 | 40/40 | 37/40 at best |
| Turning on the spot, theory 181 deg/s | 180 | 135-157 | 185 |
| Two robots and 36 pieces at 240 steps/s, computing time per simulated second | 290 ms | 223 ms | 145-231 ms |
| Same inputs give the same result, in Node, Chrome and Edge | yes | yes | yes |

Jolt was the only one that passed every test after tuning, and the only one that lets us correct single contacts, which the very light foam pieces need. MuJoCo is the fallback. The engine sits behind one adapter so it can be exchanged. Havok was only compared on paper.

**The bumper, with its measured profile and a 6 kg robot on real turning wheels:** with the frame 53.5 mm above the floor the robot always crosses and never touches. At 35 mm it scrapes, and at quarter speed it gets stuck on its belly. Nobody programmed that; it follows from the shapes.

## Settings that work

| Setting | Value |
|---|---|
| Step | 120 per second; 240 as a quality option. Never tied to the frame rate |
| Solver iterations | 20 velocity, 4 position |
| Penetration slop, convex radius | 0.5 mm, 1 mm (the defaults, 20 mm and 50 mm, are for metre-sized objects) |
| Motor | straight torque curve: torque limit = stall / free speed x speed error, capped at stall |
| Claw | position motors, both jaws steered to their shared middle like a geared pair |

## Differences from reality, on purpose

| What | Why | Effect |
|---|---|---|
| A foam piece counts as heavier only in its contact with a robot's frame or wheels (inverse mass x 0.02) | A robot thousands of times heavier would otherwise sink through it | Driving over a block lifts the robot, as it should. Claw contacts are not changed |
| Each wheel has 1 mm of springy travel | Stands in for soft tyres and the foam mat | Without it the robot turns at less than half the right speed |
| Foam does not dent | Too costly to simulate | The claw's force is limited instead |
| No air drag | Small at these speeds | Falling and thrown pieces behave slightly too lively |

## Still to check in phase 1

- Stacks and the claw with the exact pieces: 2.0 g block, 4.2 g cone with a 5 mm rounded tip. The tests used 2.5-7 g and a sharp tip.
- The claw and the frame correction together in one scene.
- Physics and drawing running at the same time, on this laptop and a weaker one.
- Firefox and Safari.

## Drawing

Plain [three.js](https://threejs.org) with its WebGL renderer. At 1920 x 1080 on the integrated GPU a test scene took 7-9 ms per frame, 14-15 ms with ambient shadows and bloom, and 21 ms with the newer WebGPU renderer. Extra effects are therefore a quality setting.

GitHub Pages cannot send the headers that multi-threaded WebAssembly needs, so nothing here depends on threads.
