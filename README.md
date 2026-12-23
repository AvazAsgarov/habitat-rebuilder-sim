<p align="center">
  <a href="https://avazasgarov.github.io/habitat-rebuilder-sim/"><img src="docs/media/banner.jpg" alt="Habitat Rebuilder Simulator: a robot carries a yellow cone past the Shared Nursery" width="100%"></a>
</p>

<p align="center">
  <a href="https://avazasgarov.github.io/habitat-rebuilder-sim/"><img alt="Play in the browser" src="https://img.shields.io/badge/play-in_the_browser-1f6feb"></a>
  <a href="https://github.com/AvazAsgarov/habitat-rebuilder-sim/actions/workflows/check-and-deploy.yml"><img alt="Checks" src="https://github.com/AvazAsgarov/habitat-rebuilder-sim/actions/workflows/check-and-deploy.yml/badge.svg"></a>
  <a href="https://github.com/AvazAsgarov/habitat-rebuilder-sim/releases"><img alt="Release" src="https://img.shields.io/github/v/release/AvazAsgarov/habitat-rebuilder-sim"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-2ea043"></a>
</p>

# Habitat Rebuilder Simulator

Practise the GENIUS Olympiad 2027 robotics game before your robot exists. Drive a robot built from the REV kit on the exact field, plant trees of foam blocks and cones, and learn what every penalty costs.

**[▶ Play now](https://avazasgarov.github.io/habitat-rebuilder-sim/)**: nothing to install, no account. You need a laptop with a keyboard.

> Unofficial. This project is not made, checked or endorsed by GENIUS Olympiad. The [official rules](https://geniusolympiad.org) always win.

![A robot picks up a block, crosses the bumper and builds a tree in a container](docs/media/match.webp)

## What you can do today

- **Solo match:** 3 minutes, the full scoring, and a list of every penalty with its reason and its points.
- **Free practice:** no clock. Learn the keys, the bumper and the claw.
- **Three levels of help:** Easy keeps you straight and moves the arm to ready positions. Hard leaves every joint to you.
- **Four cameras:** the driver's place outside the field, behind the robot, from above, and at the claw.
- **Your best results** stay in your browser. Nothing is sent anywhere.

| Drive | Result |
|---|---|
| ![The match display with score, clock and penalties](docs/media/drive.jpg) | ![The result screen lists where each point came from](docs/media/result.jpg) |

## Keys

| Key | What it does |
|---|---|
| `W` `A` `S` `D` or arrows | Drive and turn |
| `Shift` | Slow and exact |
| `Space` | Grip or let go |
| `1` `2` | Arm down to pick up a block, a cone |
| `3` | Carry |
| `4` `5` `6` | Place the first block, the second block, the cone |
| `Q` `E`, `R` `F` | Move the arm and the wrist by hand (the wrist on Hard only) |
| `C` | Next camera |
| `T` | Rescue a stuck robot: costs 50 points, as in the real match |
| `L`, `H` | Penalty list, key help |
| `Esc` | Pause |

**First tree:** drive until the ring under the claw lies on a block. Press `1`, `Space`, `3`. Cross the yellow bumper, stop with the ring in a container, press `4`, `Space`, `3`. Then bring a second block (`5`) and a cone (`6`).

## How true is it?

**The rules.** Sizes, points and penalties come from the official 2027 documents. Each number is defined once in the code and explained in [the rules reference](docs/competition/rules.md). Where the official text leaves something open, [our reading is written down](docs/competition/rule-interpretations.md).

**The physics.** Nothing is animated by hand. Motors turn wheels, wheels grip foam, and a block stays in the claw only because the fingers press hard enough. Motor data is REV's own. Drive carelessly and a cone slips, a stack falls, or the robot lands on a block.

**What is not exact.** Friction and foam are estimates until someone measures the real pieces, and the kit is only one of many. Every known difference is listed in [the physics notes](docs/design/physics-notes.md).

## What comes next

| Release | What is new |
|---|---|
| **v0.1 The field** | The exact field, the first robot, solo match, penalty list |
| v0.2 Choose your robot | Three robots to compare |
| v0.3 The opponent | A bot with three levels |
| v0.4 Training ground | Precision placement, ramp run, nursery rush |
| v0.5 VAR | Watch penalties again, go back and fix them |
| v0.6 Two players | Against each other, or as driver and operator |
| v0.7 to v1.0 | Strategy lab, tournament day, polish |

[STATUS.md](STATUS.md) says where the work stands. [The design](docs/design/simulator-design.md) explains each step.

## For developers

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/AvazAsgarov/habitat-rebuilder-sim.git
cd habitat-rebuilder-sim
npm install
npm run dev
```

TypeScript, [three.js](https://threejs.org) for the picture, [Jolt](https://github.com/jrouwe/JoltPhysics) (WebAssembly) for the physics, and no other libraries at run time.

```mermaid
flowchart LR
  keys[Keyboard] --> control
  subgraph worker [Web Worker, 120 steps per second]
    control[Control: keys to commands] --> sim[Physics]
    sim --> rules[Referee]
    sim --> replay[Recorder]
  end
  spec[(Official numbers)] --> sim
  spec --> rules
  robots[(Robots as data)] --> sim
  worker --> render[3D picture]
  worker --> ui[Match display]
```

The physics and the referee know nothing about the screen, so whole matches run in tests without a browser. A new robot is a data file and its looks; a new mode is one folder and one line. [AGENTS.md](AGENTS.md) has the map and the rules of the code.

## Documents

| Document | What is inside |
|---|---|
| [Rules](docs/competition/rules.md) and [field](docs/competition/field.md) | The 2027 game in numbers, with sources |
| [Materials](docs/competition/materials.md) | What the official pieces are and weigh |
| [REV kit](docs/robots/rev-kit.md) and [robots](docs/robots/robots.md) | What the kit can do, and three robots built from it |
| [Physics notes](docs/design/physics-notes.md) | Why Jolt, and where the simulator differs from reality |

## Help

A wrong size or a missing rule? [Open an issue](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/new/choose) with a link to the official source: that is the most useful report there is. Code is welcome too, see [CONTRIBUTING.md](CONTRIBUTING.md).

[MIT licence](LICENSE)
