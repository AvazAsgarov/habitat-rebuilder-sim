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

A practice simulator for the robotics game of the GENIUS Olympiad 2027, made for school teams who have to choose a robot before they can drive one. It has the field in its official sizes, three robots built from a real kit, real physics, and a referee who explains every penalty.

### [Play now in your browser](https://avazasgarov.github.io/habitat-rebuilder-sim/)

Nothing to install, no account, about 1.2 MB to load. Results stay in your browser. You need a laptop with a keyboard.

![Film: Roller Tube takes in a cone and two blocks, crosses the yellow bumper and sets a whole tree into a blue container. The score goes from 0 to 140](docs/media/match.webp)

> Unofficial. This project is not made, checked or endorsed by GENIUS Olympiad. The [official rules](https://geniusolympiad.org) always win.

## The game in four sentences

Foam blocks and cones lie in a shared area. A robot takes at most three at a time over a bumper to its own containers. There it builds trees: block, block, cone. As [we read the rules](docs/competition/rule-interpretations.md), a finished tree is worth 140 points, but the poster says 90, so there is a setting for both.

## What you can do today

- **Play against a bot:** three minutes, two robots, one nursery. It drives with the same keys, motors and rules as you, as Rookie, Regular or Champion.
- **Train one skill** in a short drill, with stars to earn and your own best run to race against.
- **Play alone** for your best score, or practise freely without a clock.
- **Learn from every penalty.** The referee says which rule it was, why, and what it cost.
- **Choose your help.** Easy drives calmly, keeps you straight and moves the arm to ready positions. Hard leaves every joint to you.
- **Look at everything from near.** Four cameras, and the mouse takes you round the robot down to its screws.

| Drive | Result |
|---|---|
| ![The match display: carried pieces, score, clock and penalties above, the keys below. Tree Lifter holds a whole tree](docs/media/drive.jpg) | ![The result of a match by the automatic driver: a list shows where each point came from](docs/media/result.jpg) |

## Three robots: which one would you build?

![Class Bot Plus holds one cone. Tree Lifter and Roller Tube each hold a whole tree of two blocks and a cone](docs/media/robots.jpg)

| Robot | How it works | The catch |
|---|---|---|
| **Class Bot Plus** | An arm with a claw. Brings one piece at a time | Three trips for one tree |
| **Tree Lifter** | A lift with a tall claw. Stacks the whole tree first, then brings it in one trip | Stacking needs exact driving, and [nobody has said yet that it is allowed in the shared area](docs/robots/robots.md#tree-lifter) |
| **Roller Tube** | A lift with a tube. Rollers pull in a cone and two blocks and set them down as a tree | The cone has to go in first |

They drive on the same wheels and motors, so you compare the idea and nothing else. An automatic driver played whole matches with each:

<!-- measured:start -->

| Measured | Class Bot Plus | Tree Lifter | Roller Tube |
| --- | --- | --- | --- |
| Points, exact driver | **585** (570 to 600) | **1076** (690 to 1120) | **994** (930 to 1120) |
| Trees, exact driver | 4 | 7.8 | 7.1 |
| Points, learner | **421** (420 to 430) | **562** (-180 to 700) | **671** (420 to 700) |
| Trees, learner | 3 | 4.4 | 4.8 |
| Seconds for one tree | 39 | 21 | 23 |
| Trips for one tree | 3 | 1 | 1 |
| Claw and arm keys for one tree | 18 | 16 | 10 |
| How far the hand may miss a piece | 18 mm | 18 mm | 17 mm |
| Matches with each driver | 16 | 16 | 16 |

<!-- measured:end -->

![The page Compare: a table with points, trips, keys and room for error of all three robots](docs/media/compare.jpg)

In the simulator you turn each one with the mouse and zoom in to its screws. The page Robot shows three numbers and the keys for a tree:

![The page Robot: Tree Lifter with three numbers and the keys for a tree, beside the robot itself holding a cone](docs/media/choose.jpg)

[The robots](docs/robots/robots.md) explains the numbers, the sizes and the limits.

## Drills, and a path through them

Each drill trains one skill and shows it as one number:

| Drill | What you do | The number |
|---|---|---|
| **Precision** | Build a tree beside a finished one, in the same container | The smallest gap to a wall or to the other tree, in millimetres |
| **Ramp run** | Take a full load over the bumper, turn round and come home. Your best run drives along as a robot of glass | Seconds |
| **Nursery rush** | Bring two blocks and a cone home before the bot does | Seconds |

A path of twelve steps leads from the first block to a win against the best bot. The yellow button on the home screen always starts the next step, and nothing is locked:

![The page Path: twelve trees along a strip of blue tape. Five are finished, and the robot stands at the sixth](docs/media/path.jpg)

## Keys

| Key | What it does |
|---|---|
| `W` `A` `S` `D` or arrows | Drive and turn. With `Shift` slowly and exactly. Too quick or too slow? Change the robot speed in the settings or the pause menu |
| `Space` | Grip or let go |
| `1` `2` | Down to a block, down to a cone |
| `3` | Up to carry |
| `4` `5` `6` | Down to the height of the first block, the second block, the cone |
| `Q` `E`, `R` `F` | Move the arm or the lift by hand, and on Hard also the wrist or the rollers |
| `T` | Rescue a stuck or broken robot. Costs 50 points, but nothing inside your own Starting Plot |
| `C`, `L`, `H`, `Esc` | Next camera, penalty list, key help, pause |
| `V` | Replay: see your last mistake again |
| `Backspace` | In a drill: start again. In free practice and the solo match: 5 seconds back. The match is practice then, not a best score |
| Mouse | Drag to look around the robot, wheel to come nearer. The camera key brings it back |

The number keys work on Easy and Medium. The key help follows the robot you chose.

**Your first tree, with Class Bot Plus on Easy**

1. Drive until the ring under the claw lies on a block. Press `1`, `Space`, `3`: down, grip, up.
2. Cross the yellow bumper and stop with the ring in a container. Press `4`, `Space`, `3`.
3. Bring a second block, but set it down with `5`.
4. Bring a cone: take it with `2`, set it down with `6`.

## How true is it?

- **Official:** sizes, points and penalties, from [the 2027 documents](docs/competition/rules.md). Where they leave a question open, [our reading](docs/competition/rule-interpretations.md) is written down.
- **From the maker:** the motors. The faster one turns, the less force it has left.
- **Measured on a photo:** the bumper. A robot with a low frame gets stuck on it.
- **Estimated:** how well wheels, foam and fingers grip. Nothing is glued to the claw, friction holds a piece.
- **Left out on purpose:** foam that dents, a battery that gets weak. [The physics notes](docs/design/physics-notes.md) list every known difference.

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

TypeScript, [three.js](https://threejs.org) for the picture, [Jolt](https://github.com/jrouwe/JoltPhysics) in WebAssembly for the physics. Physics and referee know nothing about the screen, so whole matches run in tests without a browser. Four places in the code that are worth a look:

- **A robot 3,000 times heavier than a foam block** would press it through the floor. [contacts.ts](src/sim/jolt/contacts.ts) corrects the weight in exactly those contacts, and nowhere else.
- **The same keys give the same match,** to the last digit. [A test](src/sim/state.test.ts) saves the state in the middle of a rescue and compares the futures.
- **A robot is one data file,** like [tree-lifter.ts](src/robots/tree-lifter.ts). The same tests make every robot cross the bumper and build a tree.
- **The keys never wait.** On a slow computer the match runs late, but a key still acts at once, thanks to [pacer.ts](src/app/pacer.ts).

## What comes next

Replays that show what went wrong (v0.5), then two players on one keyboard (v0.6). [The phases](docs/design/simulator-design.md#phases) go on to v1.0. [The status page](docs/status.md) says what works and what does not, and [the changelog](docs/changelog.md) what is new.

## Run it yourself

You need [Node.js](https://nodejs.org) 24. Version 22 works from 22.12 on, and so does 26 or newer.

```bash
git clone https://github.com/AvazAsgarov/habitat-rebuilder-sim.git
cd habitat-rebuilder-sim
npm install
npm run dev
```

[AGENTS.md](AGENTS.md) has the other commands and the map of the code.

**A classroom without internet?** Take the [offline package](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pkgs/container/habitat-rebuilder-sim) with you. One computer with [Docker](https://www.docker.com) runs it for all:

```bash
docker run --rm -p 8080:8080 ghcr.io/avazasgarov/habitat-rebuilder-sim
```

Then open `http://localhost:8080`, or the address of that computer from any other one in the same network.

## Read more, or help

[The documents](docs/README.md) about the rules, the field, the pieces and the REV kit are useful without the simulator too.

Found a wrong size or a missing rule? [Tell us](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/new/choose), with a link to the official source. Ideas and code are welcome too, see [CONTRIBUTING.md](.github/CONTRIBUTING.md).

If it helps your team, [give it a star](https://github.com/AvazAsgarov/habitat-rebuilder-sim): that is how other teams find it.

[MIT licence](LICENSE)
