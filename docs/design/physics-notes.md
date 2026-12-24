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
| A foam piece counts as 0.25 kg where a robot's frame or wheels touch it, and wherever a robot presses it against the floor | A robot thousands of times heavier would otherwise push it through the mat | Driving over a block lifts the robot, as it should. A piece at the claw keeps its real mass, and so does everything between two robots |
| Loose foam brakes a robot too much, because of the row above | Giving only pressed pieces the changed mass was tried: pieces then sank into the mat or shot away | At a fifth of full power one standing cone in front of the frame takes 10 % of the speed. Twelve cones in a block can stop a robot. Real cones would hardly be felt |
| An omni wheel is two bodies: a tread that only meets the floor and slides along its axle, and a hub that meets pieces and walls | The engine knows friction in all directions only | The tread is put back on its axle after every step. Its rollers drag with 4 % of the weight (estimate) |
| A turning robot and what it holds are shifted along their curved path | The engine moves everything straight ahead for one step | Without it a held cone creeps out of the claw after a few turns |
| Lying pieces roll with a resistance of 20 rad/s2 | The engine has no rolling resistance | A fallen cone stops instead of rolling around for the whole match |
| Walls, mat and containers are thicker on the side nobody sees | A fast piece could jump through a thin wall within one step | None that a player can see |
| Pieces are never faster than 8 m/s | Foam this light cannot fall faster through air | None in normal play |
| Each wheel has 1 mm of springy travel | Stands in for soft tyres and the foam mat | Without it the robot turns at less than half the right speed |
| Foam does not dent | Too costly to simulate | The claw's force is limited instead |
| No other air drag | Small at these speeds | Falling and thrown pieces behave slightly too lively |

## Measured in the finished simulator

| What | Result |
|---|---|
| Trees with the exact pieces (2.0 g block, 4.2 g cone with a rounded tip) | 10 of 10 stand for 10 s |
| Bumper, both directions, full and half speed, empty and with a cone | always crosses; the frame stays at least 10 mm clear |
| Four minutes of random full-power driving among 36 pieces | nothing leaves the field, nothing sinks into the mat |
| Slip of a held cone in ten seconds of spinning at full power | about 20 mm down; a block stays within 1 mm |
| Computing time per simulated second, one robot and 36 pieces | about 60 ms |

## Not checked yet

- Friction and foam values against the real pieces and the real mat.
- A weaker laptop, Firefox and Safari.

## Drawing

Plain [three.js](https://threejs.org) with its WebGL renderer. At 1920 x 1080 on the integrated GPU a test scene took 7-9 ms per frame, 14-15 ms with ambient shadows and bloom, and 21 ms with the newer WebGPU renderer. Extra effects are therefore a quality setting.

GitHub Pages cannot send the headers that multi-threaded WebAssembly needs, so nothing here depends on threads.
