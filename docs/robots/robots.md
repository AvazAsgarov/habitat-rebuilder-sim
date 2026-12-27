# The three robots

Three designs that a beginner team could build from the [REV kit](rev-kit.md). They exist so that students can compare ideas before they cut metal. All three share one chassis, so you compare how they handle the pieces and nothing else.

Every size and every motor on this page is the one that the simulator uses. The robots are described as data in [`src/robots`](../../src/robots), and they are never adjusted to make a prediction come true.

| | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Hand | Claw with one short finger on each side | Claw with two tall fingers on each side | Upright tube with two rollers at its mouth |
| Raised by | Arm, and a servo that keeps the claw level | [Lift that stays level by itself](#the-lift-of-tree-lifter-and-roller-tube) | The same lift |
| Pieces per trip | 1 | 3 | 3 |
| Trips over the bumper for one tree | 3 | 1 | 1 |
| Stops for one tree | 6 | 4 | 4 |
| Motors, servos | 3, 2 | 3, 2 | 4, 2 |
| Size at the start: long x wide x high | 47 x 40 x 47 cm | 43 x 40 x 49 cm | 47 x 40 x 49 cm |
| Mass (estimate) | 5.8 kg | 6.0 kg | 6.3 kg |

The kit has 4 motors and 3 servos, and a robot has to start inside a cube of 50.8 cm. All three keep both limits.

## Measured

<!-- measured:start -->

| Measured | Class Bot Plus | Tree Lifter | Roller Tube |
| --- | --- | --- | --- |
| Points, exact driver | **587** (570 to 600) | **1035** (740 to 1120) | **963** (840 to 980) |
| Trees, exact driver | 4 | 7.4 | 6.9 |
| Points, learner | **423** (420 to 430) | **633** (320 to 700) | **672** (530 to 700) |
| Trees, learner | 3 | 4.6 | 4.8 |
| Seconds for one tree | 39 | 23 | 24 |
| Trips for one tree | 3 | 1 | 1 |
| Claw and arm keys for one tree | 18 | 16 | 10 |
| How far the hand may miss a piece | 24 mm | 19 mm | 16 mm |
| Matches with each driver | 16 | 16 | 16 |

<!-- measured:end -->

Nobody types these numbers in. `npm run measure` lets an automatic driver play whole solo matches with each robot. It presses the same keys as a student.

- **The exact driver** aims exactly and never waits. This is what the design can do.
- **The learner** aims up to a centimetre off and thinks for half a second before each key. This is closer to your first week.
- **How far the hand may miss** counts for the most delicate pickup of that robot: it still picks up the piece and keeps what it holds.
- **Claw and arm keys** are the keys of the recipe, and those that it needs again after a miss.
- **Points** count 140 for a finished tree. The poster says 90, see [reading 1](../competition/rule-interpretations.md).

### The bot

In a match against the bot it builds by the same recipes, with the same keys. Here every level played alone on the field, 6 matches with each robot.

<!-- measured-bot:start -->

| Bot | Class Bot Plus | Tree Lifter | Roller Tube |
| --- | --- | --- | --- |
| Points, Rookie | **175** (150 to 180) | **257** (140 to 280) | **280** (280 to 280) |
| Trees, Rookie | 1 | 1.8 | 2 |
| Points, Regular | **420** (420 to 420) | **675** (550 to 700) | **653** (560 to 700) |
| Trees, Regular | 3 | 4.8 | 4.7 |
| Points, Champion | **565** (560 to 570) | **963** (740 to 1120) | **863** (840 to 980) |
| Trees, Champion | 4 | 6.8 | 6.2 |

<!-- measured-bot:end -->

`npm run measure:bot` writes this table. The robot, its keys, the physics and the points are the same for all of them, and for you. The levels differ in the [robot speed](../design/physics-notes.md#how-the-robot-follows-the-keys) that they choose, as you can too, and in how well they aim and how long they think. The result names both speeds.

- **Rookie** drives at Calm, thinks before every key and sometimes comes down beside a piece. Its hand is not exact enough for two trees side by side, so every tree gets a container of its own.
- **Regular** drives at Normal, thinks for a moment and rarely misses.
- **Champion** drives at Full, aims exactly and never waits.

**How it decides.** Again and again it lists what it could do next: take a piece, set down what it holds, or carry a loose piece off its side. For each of these it reckons the points, the seconds, and what could go wrong on the way: pieces in the way, a wall beside the hand, another robot. Then it does the best one. It knows only what you can see too. It never hits on purpose, and it pushes back only when the other robot started it.

When another robot was in its way at one place, it tries another place first. When it finds no way at all, it asks for a rescue after some seconds, but not near the end, when a rescue costs more than it brings. With nothing left to do it drives back to its start. [How the bot is made](../design/simulator-design.md#the-bot) has the details, and what we measured about its rules.

### What we expected before measuring

A prediction is worth more when it is written down before the test. These are ours, from the day the robots were designed, before any of them had driven.

| Robot | We expected | Compare it with |
|---|---|---|
| Class Bot Plus | The easiest to understand and to drive, but the most trips | The points of the learner, and the trips |
| Tree Lifter | The fewest trips and only one placement, but every pickup needs exact driving | The gap between the exact driver and the learner |
| Roller Tube | The fastest to collect blocks, but it can knock cones over, and the order is fixed | The seconds for one tree, and how far the hand may miss |

### What came out

- **Class Bot Plus: as expected.** It needs the most trips and the most time for a tree, and it gets the fewest points. But it is steady: with both drivers its matches differ the least.
- **Tree Lifter: as expected.** It needs a single trip for a tree, and the exact driver gets the most points with it. Exact driving matters: no other robot loses so many points in the hands of the learner, and its hand forgives a smaller miss than the hand of Class Bot Plus.
- **Roller Tube: half right.** We expected the fastest tree, but Tree Lifter is faster. Roller Tube needs the fewest keys. Its weak side is the aim: of the three hands, the loaded tube forgives the smallest miss.

One lost tree changes a match a lot. Trust the order of the robots more than the exact points. A test compares these sentences with the table, so they stay true after the next measurement.

The prediction for Roller Tube was made for another design. It collected from the floor, with a roller ahead of the tube and a gate under it. While building it we saw that such a roller does not fit into a container next to a tree, so now the tube comes down over a piece from above. In a simulator that costs a few lines. In the workshop it costs new metal.

## The shared chassis

| Item | Value |
|---|---|
| Layout | [Extrusion Chain Drivetrain](https://docs.revrobotics.com/duo-build/ftc-starter-kit-chain-drivetrain): 4 driven wheels, frame above the axles |
| Frame | 380 x 300 mm. The side rails are shortened, so that the robot starts inside the cube |
| Wheels | 90 mm: two grip wheels in front, two omni wheels behind |
| Between the axles, between the wheels | 273 mm, 370 mm |
| Underside | 53.5 mm above the floor |
| Drive | One HD Hex motor for each side, 18.93:1 |
| Top speed | 1.43 m/s in the simulator. [A real robot will be a little slower](rev-kit.md#what-a-robot-from-this-kit-can-do) |
| Turning with the key held | About 73 degrees per second at calm pace, 123 at normal, 191 at full. [Why these numbers](../design/physics-notes.md#how-the-robot-follows-the-keys) |
| A tap of 0.1 s | Turns the robot by about 3 degrees, or moves it by 2 cm. In slow mode 1 to 2 degrees or 7 mm |

**Why is the frame so high?** The bumper decides it. With the frame above the axles the robot keeps about 1 cm of air over the bumper. REV's Channel Drivetrain sits 3 cm lower, and built as REV shows it, it hits the bumper. [The kit page](rev-kit.md#the-bumper-decides-the-chassis) has the numbers.

**Watch the chains.** Chains and bearings hang lower than the frame, 3 cm above the mat, and the bumper is 5 cm high. Straight over the bumper they pass. Along the bumper they can catch: in a test with solid chains Class Bot Plus got stuck in 10 of 24 tries at half speed or slower. In all of them it drove along the bumper, or at 20 degrees or less to it. The simulator lets the chains pass. A real robot needs a guard below them.

**Why is one chain for two wheels good and bad?** A chain links the two wheels of a side. When one of them stands on foam or in the air, the other one gets the whole motor. That helps over the bumper and off a cone. At a wall it also lifts the front, and a robot with its hand high up can fall on its back. [What our program does about it](../design/physics-notes.md#how-the-robot-follows-the-keys).

**Why omni wheels behind?** Four grip wheels drag each other sideways when the robot turns. In the simulator a short tap on the turn key then did nothing, and a slightly longer one turned the robot 15 degrees at once. With two omni wheels behind, the robot turns around its front axle, close to the hand, and small taps give small turns. Both kinds of wheel are in the kit, so a real team can try the same comparison.

## Arm and lift

What moves the hand is different, but the program treats it the same on every robot:

- **Not faster than 100 degrees per second.** The motors could do more than twice that. Slower is easier to aim.
- **Down by its own weight.** With full power the motor would push the robot off its front wheels as soon as the hand meets a piece.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="../media/gears.jpg"><img src="../media/gears.webp" alt="Roller Tube turns in the light, then the camera goes near until the teeth of its gears fill the picture" width="100%"></picture>

The motor turns a gear with 45 teeth, and that one turns a gear with 125 teeth. So the arm turns almost three times slower than the motor, and almost three times stronger.

## What a team has to program

A robot is not only metal. Motors and servos do nothing by themselves, and much of what makes our robots easy to drive is program. They help their driver from the first minute, the same way on all three. A real robot does this only when the team has written it:

- **One key moves the hand to the right height.** Each joint has to know its angle and stop there.
- **It drives straight and keeps its speed,** also when a chain drags or the load gets heavier.
- **It turns square to the bumper** before it climbs.
- **It catches itself before it falls over.**

Try it without: with Hard help you find every height yourself, and at Full speed nothing turns the robot square. That is closer to a robot whose program has just begun.

[How our program does it](../design/physics-notes.md#how-the-robot-follows-the-keys). The page of each robot in the menu has the same list. It also names what the simulator leaves out: a guard below the chains, a program that saves the fuse, and a battery that gets weak. A real robot is also [a little slower](rev-kit.md#what-a-robot-from-this-kit-can-do).

## Class Bot Plus

One arm swings over the front of the robot. A servo in the wrist turns against the arm, so the claw always hangs level.

| Part | Value |
|---|---|
| Arm | 300 mm long, on a tower 270 mm above the mat |
| Arm motor | Core Hex behind 45 and 125 tooth gears: 270 degrees per second without load, 8.0 [N.m](rev-kit.md#motors-and-servos) at most |
| Wrist | One servo |
| Claw | One servo turns a small gear between two toothed racks, one on each finger, so both fingers move together. They open about 10 cm wide and press with 3 N each at most, so that they do not dent the foam |
| Pads | 3 cm tall, in a shallow V: a round piece slides to the middle by itself |

**How it builds a tree**

| Stop | Keys | What happens |
|---|---|---|
| Block | `1` `Space` `3` | Down, grip, up |
| Container | `4` `Space` `3` | Sets it on the floor |
| Second block | `1` `Space` `3` | Down, grip, up |
| Container | `5` `Space` `3` | Sets it on the first block |
| Cone | `2` `Space` `3` | Down, grip, up |
| Container | `6` `Space` `3` | Sets it on top |

**Natural limits**

- **One piece per trip.** Three pieces are three trips over the bumper and back, whatever the driver does.
- **Its trees are crooked.** The end of a turning arm moves on a circle. At the height of the second block it is 7 mm further forward than on the floor, and at the height of the cone 16 mm. Such a tree still stands. For a straight one, back up a centimetre before you place the cone.
- **Good in narrow places.** The claw is small and reaches every spot in a container.
- **The wall is in the way.** On its way down the arm swings further forward than where it lands. [How near to the wall](#shared-limits) it can take a piece.

## The lift of Tree Lifter and Roller Tube

Two bars of the same length turn side by side, like the arm of a desk lamp. What hangs on their front ends stays level without a motor of its own. Engineers call it a parallel four-bar.

| Part | Value |
|---|---|
| Bars | 270 mm long, 45 mm above each other |
| Motor | HD Hex with a 54.83:1 gearbox behind 45 and 125 tooth gears: 236 degrees per second without load, 12.8 N.m at most |

**The hand moves forward on its way down.** This lift too moves on a circle. We put its level position where it matters most, at the height where pieces are stacked: there the hand moves almost straight up and down. The price is paid higher up.

| Height of the hand | So far behind the place where it lands |
|---|---|
| Up to 7 cm | 2 mm at most, before or behind |
| 10 cm | 6 mm |
| 15 cm | 23 mm |
| 19.5 cm, where Tree Lifter carries | 50 mm |
| 21.5 cm, where Roller Tube carries | 66 mm |

So do not stop when the raised hand hangs right over a piece. It would land 5 to 7 cm too far.

## Tree Lifter

The lift carries a tall claw. It does not carry pieces one by one: it stacks the whole tree in the nursery, from the top down, and brings it in one trip.

| Part | Value |
|---|---|
| Fingers | Two on each side: the front one holds the upper block of a stack, the rear one the lower block |
| Height | 18 cm. A whole tree is 20 cm tall, so the tip of its cone sticks out at the top, in front of the rail |
| Pads | One for each block, 2 cm tall, in the same shallow V as on Class Bot Plus |
| Cushions | Above the upper pads, 6.5 mm thicker. They do not press. They keep the cone from sliding off its block |
| Servos | Two, one for each side. Each pulls both of its fingers through a balance bar, with 3 N together at most |

**Why two fingers on each side?** The blocks of a stack never stand exactly on top of each other. With one stiff finger for both, a block that stood 3 mm further back was left behind. The balance bar works like a pair of scales: it gives each block its share of the force.

**How it builds a tree**

| Stop | Keys | What happens |
|---|---|---|
| Cone | `2` `Space` `3` | Down, grip, up |
| Block | `6` `Space` `1` `Space` `3` | Sets the cone on the block, slides down, takes both |
| Second block | `5` `Space` `1` `Space` `3` | Sets both on the second block, slides down, takes the whole tree |
| Container | `Shift` over the bumper, then `4` `Space` `3` | Sets the tree down |

**Natural limits**

- **It stacks in the nursery, and nobody has said yet that this is allowed.** The official text allows any order, but does not mention stacking there. The simulator allows it, see [reading 9](../competition/rule-interpretations.md). If the answer is no, this robot has to bring one piece at a time, and its whole advantage is gone. **Ask the organisers before you build it.** Roller Tube stacks in the nursery too, but inside its tube, and never sets the stack down there. That is closer to plain collecting. Still, ask about both.
- **Two exact stops in the nursery.** The base of a cone is 7 mm smaller than a block all around. Come down further beside the middle than that, and the cone hangs over the edge.
- **A tall load.** A whole tree is 20 cm tall and weighs 8 grams. Drive it like a tray full of glasses, above all in turns.
- **Slow down at the bumper with a whole tree.** The robot tips there, and nothing but its own weight holds the cone down. At Normal and Full it falls out often: hold `Shift` until the back wheels are over. That takes a good second longer each time. [How often](#over-the-bumper-with-a-load).
- **Only one placement.** Every placement in a container can cost 20 points for each touch. This robot does one for a whole tree instead of three.

## Roller Tube

The lift carries an upright tube that is open at the bottom. Two soft rollers at its mouth, one in front and one behind, turn against each other and pull pieces in from below. When they stop, they lie under the lowest piece and carry everything above it.

| Part | Value |
|---|---|
| Tube | Eight posts, 82 mm wide inside (a block has 76 mm), so the driver sees what is in it. At the bottom the six posts beside the rollers bend outwards and lead a piece in. At the top they lean inwards and hold the tip of the cone in the middle |
| Rollers | 1 inch soft grip wheels in a row, 40 mm long, driven by one Core Hex motor. They turn by themselves while the tube is down and closed. On the Hard level `R` and `F` turn them in and out |
| Force | The program limits the motor to 8 N at the edge of a roller. With full power it would press more than 100 N against a jammed piece |
| Roller arms | Two plates on each roller, 7.5 mm wide, so that they stay clear of the blocks in the tube. A rubber band pulls each arm in with 1.5 N, so it gives way to a piece. A servo opens it, 42.5 mm from the middle: just enough to let a whole tree go |
| Stop | A plate of 46 x 44 mm under a 46 mm piece of extrusion, 23 cm above the mouth. The tip of a whole tree passes 6 mm below it |

**Why in front and behind?** Our first version had the rollers left and right. With open arms the hand was 14.9 cm wide, and it hit the first tree or the wall when it set a second one beside it. Turned by a quarter, the same parts are 11 cm wide, and nothing is in their way.

**Why a stop?** A block that comes in slanted can turn on its edge, and then it is three times as high. In our first version it pushed the cone up into the narrow end of the tube. The sides of a cone are so steep that friction held it there, also with open rollers, and no new cone fitted in. That spoiled 3 of 16 matches of the learner. A narrow bar did not help, because the tip slid past it. The plate does.

**How it builds a tree**

| Stop | Keys | What happens |
|---|---|---|
| Cone | `2` `Space` `3` | Down over the cone, close: the rollers pull it in |
| Block | `1` `3` | Press down over it |
| Second block | `1` `3` | Press down over it |
| Container | `4` `Space` `3` | Down, open, and lift the tube off the tree |

**Natural limits**

- **The cone goes in first.** Pieces come in from below, so what goes in first ends up on top.
- **It needs room at the wall.** The chains above the tube reach 9 cm ahead of its middle. Closer to the wall they lean on it, and the tube hangs above the piece. [How near is near enough](#shared-limits).
- **A block can turn on its edge.** It comes in slanted when the tube goes down beside its middle. Then there is no room for the next block. Open the rollers and begin again.
- **A single cone can lean in the tube.** The closed tube cannot go around a stack, so a cone that you set on two blocks falls 2.6 cm. When it leans on a roller, going up takes it along. Hold `Q` for a moment while the tube is open: the cone stands up, and then you can lift the tube.
- **It cannot count.** Nothing stops a fourth piece, and the referee takes 300 points for it.
- **Everything comes out at once.** When the rollers open, the whole load goes.
- **All four motors are in use.** There is no motor port left for another idea.

## What breaks in a crash

Only with the setting "Breakdowns". It is the same for all three: a hit on the drive base takes the chain of the nearest wheel, a hit on the hand strips its servo. [The physics notes](../design/physics-notes.md#what-a-hard-hit-breaks) have the numbers.

| At full speed | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Backwards into a wall | a chain | a chain | a chain |
| Ahead into a wall, hand pulled in (`carry`) | a chain | a warning | a warning |
| Ahead into a wall, hand low | the servo in half of the tries, else a warning | the servo | the servo |
| Ahead into a wall, hand high | a warning | the servo | the servo |
| Without one chain | it drives on and pulls to that side: ahead when a rear chain is off, backwards when a front chain is off | the same | the same |
| Without both chains of a side | it only turns to that side | the same | the same |
| With a broken hand | the piece falls out | the pieces fall out | the load stays inside, and nothing gets out or in |

At calm speed these hits are a warning at most. Tree Lifter with a high hand comes close to more. One missing chain is not felt at all at calm speed. So pull the hand in before you drive fast, and slow down before a wall.

## Over the bumper with a load

Every robot took the load of one trip over the bumper 24 times, straight or slanted by up to 14 degrees. So many times it lost a piece:

| Robot speed | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Normal | 0 | 16 | 0 |
| Full | 0 | 9 | 0 |
| Calm | 0 | 0 | 0 |
| Any, with `Shift` held | 0 | 0 | 0 |

Only Tree Lifter carries a cone that nothing holds from above. An idea for its builders: a guide around the cone, so that it cannot tip. Then this robot, too, might cross at full speed. We have not built or tried it.

## Shared limits

- A piece can stand too close to the wall of the field for a hand. The table counts from the wall to the middle of the piece. Closer than that the hand cannot take it. Look straight at the wall: 20 degrees beside that, Class Bot Plus and Roller Tube need up to 2 cm more.

  | Nearest to the wall | Class Bot Plus | Tree Lifter | Roller Tube |
  |---|---|---|---|
  | Block | 6.6 cm | even when it touches the wall | 7.2 cm |
  | Cone | 5.4 cm | even when it touches the wall | 5.2 cm |

- Two trees fit into one container, 5.5 cm left and right of its middle. All three robots build the second one in our tests without knocking over the first. So do not put the first tree in the middle.
- A fallen cone is 62 mm high, and the frame is 53.5 mm above the mat. So fallen cones are in the way of every robot: they brake it, and three of them under the frame can lift all wheels off the mat. Then only a rescue helps. Drive round fallen cones. [What happens](../design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- Servos run at 5 V from the Control Hub: about 1.1 N.m, and 0.165 s for 60 degrees (estimate).
- The battery's fuse allows 20 A for long, and two stalled drive motors already take 17 A. The simulator computes the current, but its fuse never blows. A real one does.
- Friction, foam and masses are estimates until someone measures the real parts. [The physics notes](../design/physics-notes.md) list every known difference.
