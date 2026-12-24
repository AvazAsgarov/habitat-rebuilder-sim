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

A practice simulator for the robotics game of the GENIUS Olympiad 2027, made for school teams who have to choose a robot before they can drive one. It has the exact field, three robots built from a real kit, real physics, and a referee who explains every penalty.

### [Play now in your browser](https://avazasgarov.github.io/habitat-rebuilder-sim/)

Nothing to install, no account, about 1.2 MB to load. You need a laptop with a keyboard.

![A robot picks up a block, crosses the bumper and builds a tree in a container](docs/media/match.webp)

> Unofficial. This project is not made, checked or endorsed by GENIUS Olympiad. The [official rules](https://geniusolympiad.org) always win.

## The game in four sentences

Foam blocks and cones lie in a shared area. A robot takes at most three at a time over a bumper to its own containers. There it builds trees: block, block, cone. A finished tree is worth 140 points, and a mistake costs between 20 and 300.

## What you can do today

- **Choose between three robots** that a beginner team could build, and see how they compare.
- **Play a solo match:** 3 minutes, the full scoring, and a list of every penalty with its reason and its points.
- **Practise freely** without a clock.
- **Get as much help as you want.** Easy keeps you straight and moves the arm to ready positions. Hard leaves every joint to you.
- **Look from four places:** the driver's place outside the field, behind the robot, from above, and at the claw.
- **Beat your own best score** with each robot. Results stay in your browser, nothing is sent anywhere.

<!-- New pictures needed for v0.2: the robot screen, and the match display with Tree Lifter or Roller Tube. -->

| Drive | Result |
|---|---|
| ![The match display with score, clock and penalties](docs/media/drive.jpg) | ![The result screen lists where each point came from](docs/media/result.jpg) |

## Three robots, one question: which one would you build?

<!-- Picture needed for v0.2: the three robots side by side, each holding what it can carry. -->

| Robot | How it works | The catch |
|---|---|---|
| **Class Bot Plus** | An arm with a claw. Brings one piece at a time | Three trips for one tree |
| **Tree Lifter** | A lift with a tall claw. Stacks the whole tree first, then brings it in one trip | Stacking needs exact driving |
| **Roller Tube** | A lift with a tube. Rollers pull in a cone and two blocks and set them down as a tree | The cone has to go in first |

They share the same wheels and motors for driving, so you compare the idea and nothing else. An automatic driver played whole matches with each of them:

<!-- measured:start -->
*Not measured yet: `npm run measure` writes the table.*
<!-- measured:end -->

We wrote down our predictions before we measured. [The robots](docs/robots/robots.md) shows them next to the results, with every size, every motor and the reasons behind each limit.

## Keys

| Key | What it does |
|---|---|
| `W` `A` `S` `D` or arrows | Drive and turn |
| `Shift` | Slow and exact |
| `Space` | Grip or let go |
| `1` `2` | Down to a block, down to a cone |
| `3` | Up to carry |
| `4` `5` `6` | Down to the height of the first block, the second block, the cone |
| `Q` `E`, `R` `F` | Move the arm or the lift by hand, and on Hard also the wrist or the rollers |
| `C` | Next camera |
| `T` | Rescue a stuck robot: costs 50 points, as in the real match |
| `L`, `H` | Penalty list, key help |
| `Esc` | Pause |

**Your first tree, with Class Bot Plus:** drive until the ring under the claw lies on a block. Press `1`, `Space`, `3`. Cross the yellow bumper, stop with the ring in a container, press `4`, `Space`, `3`. Then bring a second block (`5`) and a cone (`6`).

The keys are the same for every robot, but each one uses them in its own way. The key help on the screen follows the robot you chose.

## How true is it?

| What | In the simulator | How sure we are |
|---|---|---|
| Sizes, points, penalties | From the official 2027 documents, [each one explained](docs/competition/rules.md) | Official. Where the text leaves a question open, [our reading is written down](docs/competition/rule-interpretations.md) |
| Motors | They turn wheels, arms and rollers. The faster a motor turns, the less force it has left | The maker's data |
| Driving | Wheels push the robot only as hard as they grip the mat | Grip is an estimate |
| Holding a piece | Fingers press, friction holds. Nothing is glued to the claw: in long fast turns a cone slips down | Grip is an estimate |
| Stacks | They stand or fall by their weight and where they touch | Weights from the shop's page |
| Bumper | The shape of the real product. A robot with a low frame gets stuck on it | Measured on a photo |
| Foam | It does not dent. The force of the claws is limited instead | Simplified on purpose |
| Battery | It never gets weak, and its fuse never blows | Simplified on purpose |

The estimates wait for someone who can weigh and test the real pieces. All known differences are in [the physics notes](docs/design/physics-notes.md).

## How it works

```mermaid
flowchart TB
  subgraph data [Data]
    robots[(Robots)]
    spec[(Official numbers)]
  end
  subgraph worker [Web Worker: 120 physics steps per second]
    direction LR
    control[Keys to robot commands] --> sim[Physics]
    sim --> rules[Referee]
    sim --> replay[Recorder]
  end
  subgraph page [Web page: 60 pictures per second]
    direction LR
    keyboard[Keyboard] ~~~ render[3D picture]
    render ~~~ ui[Match display]
  end
  data --> worker
  page -->|"keys, once per picture"| worker
  worker -->|"positions, score, penalties"| page
```

TypeScript, [three.js](https://threejs.org) for the picture, [Jolt](https://github.com/jrouwe/JoltPhysics) in WebAssembly for the physics, and no other library at run time. The physics and the referee know nothing about the screen, so whole matches run in tests without a browser.

Some places in the code that are worth a look:

- **A robot 3,000 times heavier than a foam block.** Physics engines are bad at that: the robot would press the block through the floor. [contacts.ts](src/sim/jolt/contacts.ts) corrects the weight in exactly those contacts, so a claw that carries a piece still feels its real mass.
- **The same keys give the same match,** to the last digit. The complete state can be saved and restored in the middle of a rescue, and [a test](src/sim/state.test.ts) compares the futures. [The recorder](src/replay/recorder.ts) keeps such a state every five seconds, ready for replays.
- **A robot is one data file,** like [tree-lifter.ts](src/robots/tree-lifter.ts). The physics builds it from its parts and joints, and the tests then make it cross the bumper and build a tree. [Two made-up robots](src/sim/any-robot.test.ts) prove that no robot gets special treatment.
- **The keys never wait.** On a slow computer the match runs late, but a key still acts at once. [pacer.ts](src/app/pacer.ts) turns time into steps of equal length, and [a browser test](tests/e2e/play.spec.ts) slows the physics down on purpose.
- **Every penalty has a test that triggers it and one that comes close.** [Here](src/rules/play-penalties.test.ts) a robot trembles on the border line and pays only once.
- **No model or picture files.** The field, the robots and the hall [are built in code](src/render/world), and the soft shading in their corners is [computed when they are built](src/render/shade/occlusion.ts).
- **Twelve layers, one direction.** Each may use only the ones before it, and [a short test](tests/layers.test.ts) stops everyone who tries something else.

## Roadmap

| Release | What is new | State |
|---|---|---|
| v0.1 The field | The exact field, the first robot, solo match, penalty list | Released |
| **v0.2 Choose your robot** | Three robots, a screen to compare them, measured numbers | **Released** |
| v0.3 The opponent | A match against a bot with three levels, animated scores | Next |
| v0.4 Training ground | Precision placement, ramp run, nursery rush, a learning path | Planned |
| v0.5 VAR | Watch a penalty again, go back and fix it | Planned |
| v0.6 Two players | Against each other, or as driver and operator | Planned |
| v0.7 to v1.0 | Strategy lab, tournament day, polish | Planned |

[The status page](docs/status.md) says what works and what does not. [The milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show what is being worked on, [the changelog](docs/changelog.md) what has changed, and [the design](docs/design/simulator-design.md) explains each step.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/AvazAsgarov/habitat-rebuilder-sim.git
cd habitat-rebuilder-sim
npm install
npm run dev
```

[AGENTS.md](AGENTS.md) has the other commands, the map of the code and its rules.

## Documents

Useful for a team even without the simulator: [the rules in numbers](docs/competition/rules.md), [the field](docs/competition/field.md), [the pieces and materials](docs/competition/materials.md), and [what the REV kit can do](docs/robots/rev-kit.md). [All documents](docs/README.md) are listed by question.

## Help

Found a wrong size or a missing rule? [Tell us](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/new/choose), with a link to the official source: that is the most useful report there is. Ideas and code are welcome too, see [CONTRIBUTING.md](.github/CONTRIBUTING.md).

[MIT licence](LICENSE)
