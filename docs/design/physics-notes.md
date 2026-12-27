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
| Solver iterations | 20 velocity, 4 position; 80 velocity for everything connected with a piece in a claw, and 255 with a hand or an arm at something hard. [Why so many](#the-bars-of-a-lift) |
| Penetration slop, convex radius | 0.5 mm, 1 mm (the defaults, 20 mm and 50 mm, are for metre-sized objects) |
| Motor | straight torque curve: torque limit = stall / free speed x speed error, capped at stall |
| Wheels | one motor for each side, with a chain to each of its two wheels. So they always turn alike, and the wheel with the better grip gets what the other one cannot use. [A hard hit](#what-a-hard-hit-breaks) can take a chain off |
| Rotor of a drive motor | 0.000005 kg.m2 in the motor. Behind the gears it counts 358 times as much, so the robot starts and stops as if it was 1.8 kg heavier. The maker does not publish it: this is an estimate from the size and weight of the motor, and 0.000003 to 0.000007 are possible. Without it a wheel is so light that it jumps between standing and spinning 60 times a second when it slips. That shook pieces out of the claw |
| Claw | position motors. All fingers are steered to their shared middle like a geared pair, and each one presses with its own limited force |
| Lift | the two bars and the hand are three joints. Only the lower bar has a motor. A spring without a motor keeps the upper bar beside it, and another one keeps the hand level. They stand in for the closed frame of a real four-bar. [Why no motor](#the-bars-of-a-lift) |
| Lift going down | the program presses with 0.3 N.m at most, plus the weight of the lift. Upwards it has its full strength |
| Rollers | motors without an end position. The program limits each one to 0.1 N.m, which is 8 N at its edge |

### Why a held piece stays where it is

A foam block weighs 2 g, the parts that hold it 40 g and more. Three things made such a piece creep, turn or fall out, and each has its own cure:

| Cause | Cure |
|---|---|
| With 20 rounds the solver stops a little early in every step. That adds up to 1 mm per second | 80 rounds for a piece in a claw |
| The engine keeps contact points from step to step. On a round piece they turn along and push it | New contact points in every step for held pieces |
| For friction the engine compares two points, one on each body, a few millimetres apart. When both bodies turn, their speeds differ although nothing slides | The difference is worked out and handed to the engine |

A fourth cause was real and not the engine's: one stiff finger cannot hold two blocks that stand 3 mm out of line. Tree Lifter now has a finger of its own for each block. Its full load survived 20 of 20 trips with fast turns, before that 12 of 20.

### The bars of a lift

A robot at a wall must not get back more energy than it brought. We keep a book: what the robot has in speed and height, less the work of its motors. The motors of the wheels and of the lift may add something. Everything else can only take.

Until version 0.5 the book did not add up for the two robots with a lift. The upper bar and the hand had a motor each that made them follow. At a wall these motors worked: they lifted the robot, turned it on its back or made it swing without end. A real bar has no motor.

Now both hang on springs. A spring gives back what somebody put in, and part of it is lost. This is what a robot got back in version 0.5 while it held `W` for 4.5 seconds after the crash, in J, on average and at most of 10 tries:

| | At a wall | At a container |
|---|---|---|
| Tree Lifter | 0.71, 6.82 | 0.09, 0.77 |
| Roller Tube | 0.54, 4.66 | 0.22, 1.57 |
| Class Bot Plus, which has no bars | 0.004, 0.026 | not measured |

Now no robot gets back more than 0.01 J there, and at the bumper 0.09 J at most. That is from 4 tries for each place and each height of the hand.

A 6 kg robot with 6.8 J is as fast as 1.5 m/s. [A test](../../src/sim/energy.test.ts) keeps the book for every robot, at a wall, at the bumper and at a container.

**A light hand has to stop a heavy robot.** When a low hand meets the bumper, the whole robot pushes on it. The engine solves that push in rounds. With 80 rounds it stops too early, and the push comes a few steps late: it is still there when the robot already goes back. That made Tree Lifter leave the bumper at 1.5 m/s, three times as fast as in version 0.5. Two things cure it:

- Everything connected with a hand at something hard is solved in 255 rounds. The engine allows no more.
- The hand of a lift gets 0.001 kg.m2 on top, against tipping. **This is a help for the solver and nothing that a real hand has.** You cannot see it: the hand tips only together with the frame, and that has about sixty times as much.

We let every robot drive at the bumper at full power 244 times, at 61 heights of its hand. Straight or up to 7 degrees askew, none came back faster than 0.35 m/s. At 15 degrees four of 183 did, with 0.5 to 0.7 m/s. That is still half of the speed that they brought. For a straight Tree Lifter we also let the engine solve 1,500 rounds, which takes far too long for a game. That gave 0.2 m/s. [The same test](../../src/sim/energy.test.ts) tries every height.

What does it cost? We let two robots push a heap of 36 pieces against a wall, 2,102 steps long. With 80 rounds the middle step took 2.0 ms for two Tree Lifters and 1.5 ms for two Roller Tubes. Now it takes 3.1 and 3.2 ms. The longest step went from 4.0 to 4.3 ms and from 3.7 to 4.4 ms. There are 8.3 ms for each step. To leave out what else the computer does, each run was played four times, and for every step the shortest time counts. We did that twice for each robot, and these are the slower numbers of the two.

**The rotor of the lift motor is missing.** Inside the motor something turns too, and behind the gears it counts 23,000 times as much. If it is like the rotor of a drive motor, that is about 0.12 kg.m2 on the lower bar. The drive wheels have their rotor in the simulator, the lift does not. When the lift starts, that hardly matters: it would take about 0.02 s longer. A blow from below matters more. A real hand then holds against it as if it were 1.6 kg heavier. These are estimates, nobody has measured them.

**A hand that bends also swings.** The hand of Roller Tube is still within 1 mm after 0.89 s on its way down, before it was 0.69 s. Tree Lifter needs as long as before.

**How far does a crash throw a robot back?** All at full speed into a wall, with the key held down. Each number stands for 12 tries, straight and slanted: how fast the robot goes back, how far, and how far it tips.

| | Before | Now |
|---|---|---|
| Tree Lifter, hand low | 0.5 to 0.7 m/s, 8 to 12 cm, 16 degrees | 0.1 to 0.2 m/s, 1 to 2 cm, 4 degrees |
| Tree Lifter, hand high | 0.5 to 0.6 m/s, 9 to 12 cm, 22 degrees | 0.1 to 0.2 m/s, 1 to 2 cm, 4 degrees |
| Tree Lifter, hand at `carry` | up to 0.7 m/s and 21 cm, some on their backs | less than 0.1 m/s, less than 1 cm, 1 degree |
| Roller Tube, hand low | 0.5 m/s, 5 to 6 cm, 12 degrees | 0.1 to 0.2 m/s, 1 to 2 cm, 5 degrees |
| Roller Tube, hand high | 0.4 m/s, 5 to 7 cm, 14 degrees | 0.1 m/s, 1 to 2 cm, 4 degrees |
| Roller Tube, hand at `carry` | 0.6 to 0.7 m/s, 15 to 25 cm, some on their backs | less than 0.1 m/s, less than 1 cm, 6 degrees |
| Class Bot Plus, hand low | 0.3 to 0.4 m/s, 3 to 5 cm, 8 degrees | 0.1 m/s, 2 to 3 cm, 6 degrees |
| Class Bot Plus, hand high | up to 0.6 m/s and 27 cm, some on their backs | up to 0.2 m/s and 6 cm, 13 degrees |

**How far does a lift bend?** We use 200 N.m for a whole radian, so 100 N at the lowest point of the hand turn it by 6 degrees. That is an estimate for thin aluminium and plastic brackets. How soon the bars stop swinging is an estimate as well: a bar that bends at 1 radian a second is held back as much as one that is bent by 0.05 radians. Nobody has measured either of them.

## Differences from reality, on purpose

| What | Why | Effect |
|---|---|---|
| A foam piece at a robot counts as heavier than it is: 0.25 kg where the robot stands on it, 0.013 kg where the robot pushes it sideways, and 2 kg where it pushes the piece against a wall, the side of the bumper or another robot. [How we count](#how-heavy-is-a-piece-at-a-robot) | A robot thousands of times heavier would otherwise push it through the mat or the wall. Nothing sinks into the mat from a push sideways, so a smaller number is enough there | Driving over a block lifts the robot, as it should. A piece in the claw keeps its real mass. On the floor a piece presses with its own weight only |
| When several parts of one robot touch a piece, it counts alike for all of them | With two numbers for one piece the forces no longer fit together, and the robot pushes itself. A cone stuck between two bars of the frame drove robots off at up to 5 m/s, and the claw of Tree Lifter once jumped up at 4 m/s | None that a player can see. We put 720 robots down in the middle of standing pieces, and none got faster than 1 m/s |
| Standing cones sometimes brake a robot too much, because of the row above | With their real mass, pieces sank into the mat or shot away | In the middle of 12 tries one cone takes 0.1 to 0.2 % of the speed and five cones take 0.5 to 2.7 %. Twelve cones in one block take 2 % at full power, in the middle of 96 tries, and 4 to 5 % on average. Real ones would take about 1 %. When a cone falls under the frame it can carry a part of the robot, and the wheels lose grip. In the worst try five cones took 55 % at full power, and twelve took 44 %. Before, twelve cones stopped every robot at a fifth of the power and took half of its speed at full power |
| The frame is open between its bars, as on the real robot. Above the bars everything is one box | The parts up there have many small gaps, and a shape for each would cost too much computing time | A cone can stand between two bars, but only as deep as the bars are thick |
| Only the frame and the wheels dent foam | A claw presses with little force and would leave a mark of a few tenths of a millimetre | See [Foam gives way](#foam-gives-way) |
| An omni wheel is two bodies: a tread that only meets the floor and slides along its axle, and a hub that meets pieces and walls | The engine knows friction in all directions only | The tread is put back on its axle after every step. Its rollers drag with 4 % of the weight (estimate). The hub has a second motor that makes it follow the tread. It is always one step late and brakes a little: robots reach 1.43 m/s instead of the 1.49 m/s of the free motor. Without it they cross the bumper as often, but Roller Tube needs 3.7 s instead of less than 3.5 s to turn off it, and a low hand that rocks on the bumper gets 0.46 J back instead of 0.2 J at most. So we kept it |
| Each wheel has a guard of almost the same size that belongs to the frame. Only walls, containers and other robots touch it | Wheels weigh a fiftieth of the robot. A wall that stops only the wheel cannot stop the robot within one step | Before, a tail that swung against a wall went up to 25 mm into it, and a wheel could hook onto the wall of a container. Now it is 3 mm at most |
| A turning robot and what it holds are shifted along their curved path | The engine moves everything straight ahead for one step | Without it a held cone creeps out of the claw after a few turns |
| Lying pieces roll with a resistance of 20 rad/s2 | The engine has no rolling resistance | A fallen cone stops instead of rolling around for the whole match |
| Walls, mat and containers are thicker on the side nobody sees | A fast piece could jump through a thin wall within one step | None that a player can see |
| No part of a robot moves faster than 5 m/s, and only wheels and rollers turn faster than 40 rad/s | A last net, for the moments in which the engine gets a push wrong | None in normal play: robots drive at up to 1.66 m/s. In rough matches some part of a robot goes over 2.6 m/s for a moment in 46 of 200 |
| Pieces are never faster than 8 m/s | Foam this light cannot fall faster through air | None in normal play |
| Each wheel has 1 mm of springy travel | Stands in for soft tyres and the foam mat | Without it the robot turns at less than half the right speed |
| Chains, gears, motors and servos are simple boxes and discs | Their real shapes would cost too much computing time | Nothing passes through them any more. A box can stop a piece up to 1 cm before it reaches the drawn part, and a loose wire can still touch one |
| Chains and bearings below the frame pass through the bumper | They hang 3 cm above the mat, and the bumper is 5 cm high. When they could touch it, Class Bot Plus got stuck in 10 of 24 tries at half speed or slower, always when it drove along the bumper or nearly so | On a slanted way over the bumper the picture shows a chain up to 15 mm inside it. **A real robot like this needs a guard for its chains, or it can hang on the bumper** |
| Chains and axles are nearly smooth for foam | They run along with the wheels and carry a piece on. Our shapes for them stand still and would brake on it | With three to five loose pieces at the foot of the bumper, robots stopped for a second or more in 28 of 288 tries. Now it is 129 of 1,776, and 109 in version 0.5.0 |
| Containers are 4.9 in deep and the bumper is 245 x 50 mm; the official text says 4.75 in and 10 x 2 in | These are the sizes of the products that the official page links to | The container rim is 4 mm higher, the bumper 9 mm narrower and 1 mm lower than in the text |
| The mat gives way by 1 mm under a wheel, and not at all under a piece | Too costly to simulate | A cone under a robot stands a little too high, by less than a millimetre |
| No other air drag | Small at these speeds | Falling and thrown pieces behave slightly too lively |
| A contact that would push a piece or a robot through the thing it touches is left out for one step | About once in 100,000 contacts the engine takes the opposite direction. Of 2160 cones that fell over, 4 went through the mat | None that a player can see. Now it is 0 of 9360. Between two robots it happens in 70 of 600 rough matches. [More](#when-the-engine-goes-wrong) |
| The mat can only push up | The same fault once pushed the claw of a fallen robot 16 cm down into the mat, and the robot flew up at 128 m/s | None that a player can see |
| A piece that gets out of the field is put back at the nearest free place. A fallen cone stays fallen | Nobody can fetch it during a match | Rare. The simulator counts how often it happens |
| No fuse, no weak battery, no drag in chain and axles | Their values are not known for this kit | A real robot is a little slower, and long pushing can blow its fuse |

## How heavy is a piece at a robot?

The engine solves all pushes of a step in rounds. It gets lost when a robot of 6 kg stands on a cone of 4 g: the cone sinks into the mat. So a piece at a robot counts as heavier. Six rules keep that honest:

1. **One mass for everything.** The piece counts the same against the robot, the floor and other pieces. Until version 0.5 only the push of the robot counted that way. Then the robot felt the friction of the foam many times too strong, and twelve standing cones stopped it.
2. **On the floor only its own weight.** The heavy piece is pulled down with its real 2 to 4 g, so its friction stays as small as it is.
3. **Heavy only with something behind it.** A piece counts 2 kg when it cannot give way: between the robot and a wall, or between two robots. When it only slides along the wall, it counts as anywhere else. In between, the share of the push that the wall takes decides. Without this rule, one cone at the wall took half the speed of a robot at full power.
4. **A row counts as one.** When a piece leans on another one and that one on a wall, each of them has to carry the whole push. The same goes for a stack under a robot and for a row between two robots. There all pieces count the same. Other pieces that only touch it count a tenth.
5. **Light again in small steps.** A piece gets lighter by half at most in one step. The engine starts each step from the pushes of the last one. A cone that went from 2 kg back to 4 g at once kept the big pushes and threw a robot away at 48 m/s.
6. **Heavier at once only at the first touch.** A claw that lands on a block needs the bigger number in the same step, or it sinks in. So in that one contact the piece counts more. A piece that the robot touches already waits for the next step. Before that, a robot flew off in 2 of 400 matches with rough driving. We looked into one of them: a block between claw, frame, bumper and mat counted 2 g on one side and 0.25 kg on the other. The engine lost its way, and the robot flew off at more than 500 m/s. At a first touch with several parts at once, the fault can still happen.

[Tests](../../src/sim/mass.test.ts) check all of them.

### When the engine goes wrong

The engine sometimes gets a push wrong. We count that in clumsy matches: two robots drive for 90 seconds without care, press on pieces, and drive into each other. The first two columns are the same 200 matches:

| | Version 0.5.0, 200 matches | Now, the same 200 | Now, 400 others |
|---|---|---|---|
| A robot gets faster than 3 m/s and flies off | in 2, once at 520 m/s | in none | in none |
| A robot jumps more than 5 cm, or tips by more than 17 degrees, within one step | in 2, the same two | in none | in none |
| A robot stands more than 10 cm above the mat for a while | in 4 | in 3 | in 5 |
| A robot tips over by more than 90 degrees | in 3, two of them flew off | in none | in 1 |
| A part of a robot reaches 5 m/s, or 40 rad/s if it is no wheel | in 20, for 1,021 steps together | in 1, for one step | in 1, for one step |
| A part of a robot gets faster than 2.6 m/s | in 110 | in 46 | in 91 |

5 m/s and 40 rad/s are the net. Version 0.5.0 had none.

Why does a robot stand so high? We looked at all nine matches of version 0.6.0 in which one did. Each time the hand of the other robot was under it and lifted one side. In two of them the robot then fell over. The notes of version 0.6.0 said that no robot did. That was a mistake in our counting.

The net and the other changes of version 0.6.0 do most of the work here. We also played the first 200 matches without rule 6, but with the net. They had one jump, as many as with the rule, and no part of a robot reached the net. So these matches do not show that rule 6 helps. One moment does: in the match in which a robot flew off, we went on from one step before with rule 6 and without it. Without it the robot is gone, with it nothing happens.

**A contact on the wrong side.** In version 0.6.0 a robot still jumped in 4 of these 600 matches. Within one step it moved by 4 to 13 cm and leaned by 19 to 49 degrees, and then it fell back on its wheels. The cause was the same each time. Two robots touched, one of them with the guard of a wheel, and the engine took the wrong direction. It said that the contact was 2 mm deep. But the points of this contact lay on the far sides, about 40 cm deep in the other robot. So the engine pushed the robot out through the far side.

Such a contact contradicts itself, and that gives it away. In a healthy contact between two robots no point lies more than 6 mm deeper than the contact itself. In the wrong ones it is 13 mm or more. So we leave out every contact between two robots with more than 10 mm, for one step. That happened 111 times, in 70 of the 600 matches. No robot jumps in them any more. The other 530 matches went exactly as before.

## Foam gives way

The pieces are expanded polystyrene, the white foam of packaging. Where the frame or a wheel presses on it, it gives way. Then most of the dent comes back.

| | Block | Cone | Where the number comes from |
|---|---|---|---|
| Density | 17 kg/m3 | 24 kg/m3 | size and weight in [Materials](../competition/materials.md) |
| Pressure at which it gives way | 90 kPa | 150 kPa | A slow press by a tenth of the height needs 83 to 96 kPa and 135 to 158 kPa at these densities, between the rows of [ASTM D6817](https://cdn.standards.iteh.ai/samples/84005/37b04f0a98ec4941a9ffda5db473055e/ASTM-D6817-13.pdf) and of [Syracuse University](https://geofoam.syr.edu/members/standards-table.html) |
| Part of a dent that stays | 30 % | 40 % | 25 to 37 % and 35 to 50 %, worked out from [tests of 2022](https://www.mdpi.com/1996-1944/15/21/7548) |

**How it works.** After every step the simulator compares each force with what the foam can carry at that depth: the pressure times the area that touches. The edge of a cone is a wedge, so the area grows with the depth. Where the force is too big, the robot may go a little deeper into the piece. A fallen cone under a level frame gives way by 1 mm for each 9 N, and the whole robot weighs 57 N.

**The size of a piece never changes.** Only the robot reaches deeper into it. The referee and the drills measure the unpressed piece, and pieces on each other stand as before.

What is an estimate:

- The touching strip is 20 mm wide. A wheel is 25 mm wide, and the edge of a cone is round.
- Foam springs back within 0.05 s, and nothing presses deeper than 12 mm.
- A fast hit makes this foam [up to 40 % stiffer](https://www.frontiersin.org/journals/mechanical-engineering/articles/10.3389/fmech.2025.1718011/full). We leave that out.
- Friction between foam and aluminium: 0.42 at rest, 0.35 when it slides. We found no test of this pair. Tests of polystyrene [on two plastics](https://geofoam.syr.edu/members/friction.html) and on steel gave 0.29 to 0.70 at rest and 0.23 to 0.40 when it slides. We took a value near the middle.

### What a fallen cone does to a robot

![Class Bot Plus, Tree Lifter and Roller Tube from below, each with cones and blocks under its frame](../media/under-the-robots.jpg)

The pictures show three robots that drove without care, seen through the mat. They are among the moments in which a piece was pressed hardest. No piece sits inside a motor, a chain or the battery plate.

A fallen cone is 62 mm high at its thick end. The gap under the frame is 53.5 mm. So a cone that lies in the way is 8.5 mm too high, and foam gives way by only 2 to 4 mm of it. The forces say what happens next:

- **A wheel at the thick end** meets the cone so high up that it pushes it along.
- **A wheel at the thinner part** climbs over it, or it slips in front of it. Then a run-up or another way helps.
- **A bar of the frame** rolls the cone in and climbs on it. Some weight of the robot now rests on the cone, and the wheels have less grip.
- **Three or more fallen cones under the frame** can carry the whole robot. Then no wheel has grip, and no key helps. A real team would have to lift the robot. In the game it is a rescue.

How often does that happen? A modelled player drove without care through a full nursery, 90 seconds in each run. After 2 seconds without moving it tried eight ways out, one after the other.

| In 90 seconds | Now | Version 0.2 |
|---|---|---|
| Stops of 2 seconds or longer | 3.4 (3.1 to 3.7) | 3.2 (2.8 to 3.6) |
| Time lost in them | 10.4 s (9.3 to 11.5) | 14.5 s (12.7 to 16.4) |
| Traps: none of the eight ways helped | 0.05 (0.02 to 0.07) | 0.40 (0.30 to 0.51) |
| Runs | 216: 24 nurseries, 3 robots, 3 paces | 144: 48 nurseries, 3 robots |

In brackets is the range in which the true number lies with 95 % certainty. So a robot stops about as often as in version 0.2, but it loses less time and almost never hangs for good.

The display says how to get free. It knows two reasons: the bumper, and a fallen cone under the frame. When neither fits, but `W` or `S` is down for three seconds and pieces stop the robot, it says "Something holds the robot" and names the key for the other way. It stays silent while the robot leans on a container, a wall or the other robot, because there a driver may hold the key on purpose.

One more reason has a sentence of its own: the hand is still down in a container. Its wall then holds Tree Lifter and Roller Tube, as a real one would. After two seconds with `S` down the display says "The hand is still in the container" and names the key that lifts it. The slanted wall pushes the light arm of Class Bot Plus up, so that robot gets out by itself.

A robot on its back or side cannot drive at all. When it leans by more than 60 degrees for a whole second, the display says "Your robot has fallen over" and names the key for a rescue. The other hints for getting free stay silent then. On the bumper no robot gets there: it leans by 19 degrees at most.

We counted this with a careless modelled player, one minute in each of 12 nurseries: Class Bot Plus at normal pace, Roller Tube at calm pace, Tree Lifter at both. In 107 stops of three seconds, 89 already had one of the two older hints. The new one came in 14 more, and following it freed the robot in 12. The last 4 stay without a hint: in 3 of them a corner of the robot touched the outer wall, and in 1 the player only held a turn key.

## Measured in the finished simulator

| What | Result |
|---|---|
| Trees with the exact pieces (2.0 g block, 4.2 g cone with a rounded tip) | 10 of 10 stand for 10 s |
| Bumper, both directions, full and half speed, empty and with the full load, all robots | always crosses; the frame stays at least 9 mm clear, and nothing falls out |
| Random full-power driving among the pieces of a nursery, 96 games of 60 s | no robot and no piece leaves the field |
| Robots that lie on their back, nose or side and move their hand, half of them with a rescue, 300 tries | nothing gets faster than 2.3 m/s, about as fast as a fall from 27 cm |
| Drawn parts of a robot inside a piece, 8 games of 40 s with each robot | 7.6 mm at most. The deepest places are at the bars, the chains and the wheels, where they press a dent into the foam |
| Slip of a held piece in ten seconds of spinning at full power | 0.7 mm with Class Bot Plus, 1.7 mm with Tree Lifter, 2.8 mm with Roller Tube |
| Full load through three fast turns, 20 trips with different directions and small errors in aiming | Tree Lifter and Roller Tube keep it in 20 of 20 |
| Second tree next to a finished one, aimed up to 10 mm off | Roller Tube: 14 of 14 stand, and nothing touches a wall |
| Tilt of the hand while the arm or lift moves | below 0.5 degrees |
| Computing time per simulated second, two robots that push 48 pieces around, on a computer of GitHub | 178 ms with Class Bot Plus, 222 ms with Tree Lifter, 278 ms with Roller Tube. The chain, the open frame and the foam that gives way are 15 to 22 % of the time before them |
| Saving the memory of the referee, on a busy computer | 7 to 8 KB as text, 0.3 ms to save and 0.2 ms to restore. Once a second that is about 1.4 MB in a match |

What each robot does in the same test:

| | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Mass | 5.8 kg | 6.0 kg | 6.3 kg |
| Top speed on the mat | 1.43 m/s | 1.43 m/s | 1.43 m/s |
| Turning on the spot at full power | 5.2 rad/s | 5.0 rad/s | 5.2 rad/s |

## How the robot follows the keys

A key is only on or off. The driver of a real robot has a stick, and a program between the stick and the motors. Ours does what teams program, in [src/control](../../src/control). The motors and the floor stay the same.

**It keeps the speed.** Slow mode used to be a fifth of the motor power. That is about 15 N of push, too little for the foot of the bumper, and the robot stood still in front of it in 85 of 86 tries. Now the program compares the speed with the speed that the flat mat would give, and adds power where it is missing. Real motors count their turns for this, and the setting is called `RUN_USING_ENCODER`. Our program looks at the speed of the robot, not of its wheels.

**It gives up at a wall.** On the bumper the program may go up to 55 % of the motor, everywhere else up to 30 %. When the robot needs the added power for longer than 0.7 s and stands level, the program takes it back until the key is up. A real program sees the same: the motors use much current, and the wheels do not turn. On the bumper the robot tilts, so there it may go on. After a rescue everything starts from zero.

**It keeps the turning speed in the same way.** A robot that stands along the bumper, two wheels on each side, can now turn on the spot until it looks across. That takes 1.2 to 2.8 seconds. Where the foot of the bumper stops the turn, the program turns back for a moment and comes again with full power, as you rock a car out of snow. Once the robot looks across, the swing is over, also with the key still down.

**It turns square on the bumper.** The bumper pushes the front of a slanted robot aside, until the robot stands along it. So at calm and normal pace the robot turns by itself until it looks across, but only on the bumper, only while it drives, and never while the player holds a turn key. More than 50 degrees off, it does not drive until it has turned, also with a turn key down: at the side wall, driving would block the turn. **The key of the player wins:** when the robot has not turned by at least 3 degrees within half a second, `W` and `S` count again. Before, a robot with one corner on the bumper could stand still while a key was down. Now all robots moved off within 2 seconds, in 576 tries of that kind. A real robot can do this too: it knows its place from the turns of its wheels, and its heading from the gyro in the Control Hub. At full pace the player does this alone, as in version 0.2.

| Not over the bumper within 6 s | Calm | Normal | Full, no help |
|---|---|---|---|
| Players who hold `W` and never steer, without this program | 7 of 24 | 6 of 24 | 6 of 24 |
| The same players with it | 0 of 24 | 0 of 24 | 6 of 24 |
| Players who steer, but late and sometimes the wrong way, each robot | 0 of 48 | 0 of 48 | 2 of 48 |
| The same with `Shift`, all robots together | 6 of 144 | 5 of 144 | 8 of 144 |

These are modelled players who come 40 to 75 degrees askew. The first two rows are Class Bot Plus. Who comes straight gets over nearly always.

**It does not fall over at a wall.** A raised hand leans on the wall while the wheels push on. The front lifts, and then the back wheels do all the pushing: a chain links the wheels of a side, so the whole motor works on the wheel that still has grip. The robot climbs the wall and falls on its back. Letting go of the key does not save it, because it is already on its way. So the program watches the tilt. Above 25 degrees it drives the wheels back under the robot, until the robot is below 8 degrees again.

This is the one help that also works at full pace. It is for safety and does not help with driving: a robot on the bumper tilts by 19 degrees at most, empty or loaded, with its hand up or low, straight or up to 45 degrees slanted. That was so in 431 of 432 crossings. In the last one Class Bot Plus would have fallen over, and the program saved it. Some teams in other robot games write such a program and call it "anti-tip". We assume that the gyro in the Control Hub feels the tilt fast enough.

**It does not climb the same wall twice.** With the key still down the robot would drive at the wall again, rise again and come down again. Tree Lifter and Class Bot Plus did that up to 15 times in 8 seconds. So after such a rescue the motors get little power, until you let go of the key or the robot is somewhere else. We looked for a power that lifts no robot at the wall and still gets it over the bumper. Class Bot Plus and Roller Tube cross the bumper from 30 % on, wherever they can cross it at all. With 35 % against the wall the front rose by 14 degrees at most. Only once, with a load, Tree Lifter went up all the same. The program still watches for that. Without a load it goes up at about 55 %, Class Bot Plus at about 75 %.

| Rescues while `W` or `S` is down for 8 s, 432 tries at walls, corners and the bumper at each pace | Most before | Most now |
|---|---|---|
| Class Bot Plus | 15 | 3, in one try |
| Tree Lifter | 15 | 1 |
| Roller Tube | 3 | 1 |

**It stops pushing when something throws it back.** A robot can bounce at a wall while the key is down. The wheels push the hand against the wall, the bars of a lift bend like a spring, and the spring pushes the robot back. A real team would not let its robot hammer at a wall. So the program counts: thrown back twice in the same place, the motors get 25 % of their power. After the third time they get none. Letting go of the key gives all of it back, and so does another place. It never acts on the bumper or right in front of it, because there a robot needs all its power. A real drive hub does something like it: it turns down the current of a motor that cannot turn.

| Robots that still swing 4 seconds after `W` goes down | Without the program | With it |
|---|---|---|
| Tree Lifter at a wall, in a corner, at a container | 2, 0 and 2 | 2, 0 and 1 |
| Roller Tube | 1, 0 and 2 | 1, 0 and 2 |
| Class Bot Plus | 5, 1 and 1 | 4, 1 and 1 |

So today the program has hardly anything left to do. Since [the bars have no motors and a light hand really stops the robot](#the-bars-of-a-lift), the robots come to rest by themselves. We keep it for the rare case.

Each number counts 168 tries with 168 different starts: all paces and 7 hand positions. A swing counts from 3 mm on. After 3 seconds 1,491 of the 1,512 robots with the program stood still, and that includes the way to the wall.

The program does not make the bumper harder. With and without it the robots got over the bumper equally often. That is also why Roller Tube can still bounce there with its tube down.

Robots that fell on their backs at full pace, of 72 for each start:

| | With a run-up of half a metre | From standing at the wall |
|---|---|---|
| Class Bot Plus, without the program | 26 | 17 |
| Tree Lifter, without the program | 16 | 15 |
| Roller Tube, without the program | 9 | 10 |
| With the program, 144 tries for each robot and each of the three paces | 0 | 0 |

Each of the six ready positions was tried equally often. The dangerous ones are the hand in front of the wall and high up: carry for the two robots with a lift, `place-cone` and `pickup-cone` for Class Bot Plus.

Which part of the robot does it? Falls in 16 tries at full pace with a run-up, in the position for driving, without the program:

| | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| With the chain and the turning energy of the motors | 0 | 11 | 16 |
| Only the chain | 0 | 6 | 16 |
| Only the turning energy | 0 | 3 | 10 |
| Neither | 0 | 3 | 1 |

The counts in these three tables are from version 0.5. The bars of the two lifts still had motors then, and those did a part of the lifting. Now [a crash at full speed](#the-bars-of-a-lift) tips Tree Lifter by 4 degrees at most, Roller Tube by 6 and Class Bot Plus by 13. That was in 12 tries for each position of the hand, with the program. We did not count again without it.

**For a real team:** a robot with linked wheels and a hand high in front can climb a wall and fall. Carry low, brake before the wall, or program the anti-tip.

| Number | Value | Reason |
|---|---|---|
| Time to follow on the flat mat | 0.15 s | measured. The rotors of the motors have to get faster too, so it is longer than the mass of the robot alone would say. With it the program adds nothing on the flat mat |
| Lag that is normal | 15 % | a full load makes the robot start later |
| Power added for each missing metre | 7 times the motor in full. For turning half as much | the robot is on the bumper after about half a second of slow driving. Much more, and it would swing |
| Power that only beats the friction in a turn | 5.4 % | measured: with less, the wheels do not slide sideways |
| Most power with the added part | 55 % on the bumper, 30 % elsewhere | the bumper needs up to 52 % in slow mode. At a wall the same push would lift the front |
| Patience of turning square | 0.5 s without 3 degrees of turning | a turn that works is faster than that |
| Patience at a wall | 0.7 s | with 0.4 s a robot 30 degrees askew no longer gets onto the bumper at full pace. Tree Lifter leans on the wall by 3.4 degrees in that time and then stands again |
| Power for turning square | 35 % at most | as much as the turn key gives at normal pace |
| Most power after a rescue at a wall | 35 %, until the key is let go or the robot is 0.5 m away | less than 30 % does not get a robot over the bumper, more lifts it at the wall again. The rescue itself moves a robot by less than 0.3 m |
| Power for a robot that is thrown back | 25 % after the second time, none after the third, within 25 cm | one time is a normal crash. With 25 % it can still line up with the wall. With its hand high up, a lift swings even at 15 % |
| Memory between two taps | 1.5 s | without it a player who only taps never gets onto the bumper |

**The three paces**

| | Calm | Normal | Full | Reason |
|---|---|---|---|---|
| Driving power | 60 % | 100 % | 100 % | on normal, 2.5 m take 2.18 s instead of 2.01 s, less than a tenth more |
| Turning power | 22 % | 33 % | 50 % | sets how far a turn goes on while the player reacts |
| Start | 9 % for driving, 22 % for turning, then growing to the most in 0.5 s | the same | even, in 0.25 s | a tap of 0.1 s moves 2 cm or 4 degrees. With less than 22 % the turn hardly beats the friction |
| Stop of driving | 0.12 s | 0.15 s | 0.25 s | short, but a full load stays in the hand |
| Stop of turning | at once, motors against the turn | the same | 0.25 s | on full the robot rolls on for 42 degrees |

| Class Bot Plus | Calm | Normal | Full |
|---|---|---|---|
| Tap of 0.1 s, forward | 18 mm | 19 mm | 60 mm |
| Tap of 0.1 s, turn | 3.2 degrees | 3.3 degrees | 2.8 degrees |
| Top speed | 0.90 m/s | 1.43 m/s | 1.43 m/s |
| Way to a stop | 18 cm | 31 cm | 38 cm |
| Turning speed | 74 degrees/s | 124 degrees/s | 193 degrees/s |
| Too far in a turn of 90 degrees, letting go 0.2 s late | 18 degrees | 30 degrees | 81 degrees |

The other two robots are within a tenth of these numbers. Slow mode has the same speeds at every pace. Only the end of a turn differs, because calm and normal brake it: a tap of 0.1 s turns 1.1 degrees at calm and 2.1 at full. The automatic driver plays at full pace.

## What a hard hit breaks

Real robots from this kit break: a servo strips its gears, a chain jumps off. With the setting "Breakdowns" ours do too. It is off at first. The numbers are in [src/spec/strength.ts](../../src/spec/strength.ts), the counting is in [src/sim/robot/hits.ts](../../src/sim/robot/hits.ts).

**How hard is a hit?** The engine knows every push on the robot from outside. Divided by the mass of the robot, a push is a sudden change of its speed. We add up what comes within 0.025 s. So driving at full power against something counts little, and a stop at a wall counts a lot. The joint that carries the arm or the lift tells how much of the push came through the hand, and how much through the drive base. For the drive base only pushes along the floor count: its wheels are made for landings.

| Where the hit lands | "That was hard." | Something breaks | What breaks |
|---|---|---|---|
| Drive base | 0.75 m/s | 1.0 m/s | the chain nearest to the blow. Its wheel no longer pulls |
| Hand, arm or lift | 0.5 m/s | 1.4 m/s | the servo of the hand. The hand no longer holds |

**Which chain?** Every wheel has a chain of its own to the motor of its side. A push points away from the place where it landed. When it does not go through the middle of the robot, it also turns the robot. From the direction and the turn we know the corner that was hit, and the chain of the wheel there jumps off.

**What is lost with it?** That wheel only rolls along, and the other wheel of the side gets the whole motor. At calm speed you do not notice it. At full speed the robot pulls to this side. A robot that starts leans on its wheels behind, so those carry most of its push. When one of them has no chain, the wheel ahead of it cannot bring the whole motor to the floor and slips. So you feel a missing rear chain when you drive ahead, and a missing front chain when you drive backwards. Without both chains of a side the robot only turns.

This is how far a robot turns by itself when `W` or `S` is down for 1.2 seconds. All robots and all help levels, along the field and 25 degrees askew:

| Off | Calm | Normal | Full |
|---|---|---|---|
| A rear chain, driving ahead | 0 degrees | up to 4 | up to 19 |
| A front chain, driving backwards | 0 degrees | up to 9 | up to 25 |
| Both chains of a side, driving ahead | 31 to 58 degrees | 135 to 162 | more than 200 |

The help of Easy steers against the pull, but only near the lines of the field: there the robot stays straight at every speed, also over the bumper. On a slanted way it pulls as on the other levels. Turning on the spot works as before.

**Is a repair worth it?** It costs 50 points and 5 seconds. We let the bot lose something after 40 seconds of a match, once with a repair and once without, on all three levels and with all robots. With one chain off, driving on was better in 66 of 72 matches, by 50 points on average: that is the price. Without both chains of a side it was worse in all 36 matches, by 560 points on average. So the display says "Drive on" for one chain, and the bot does the same. For the last 25 seconds nothing is repaired any more.

**What our robots feel**, all three, straight at the wall, in m/s:

| | Drive base | Hand |
|---|---|---|
| Four whole matches of the automatic drivers, alone on the field | up to 0.42 | up to 0.08 |
| Over the bumper with a full load, straight or slanted, calm or full, both directions | up to 0.51 | 0 |
| The same, but so slanted that the robot hits the side wall | up to 0.89 | up to 0.58 |
| Backwards into the wall at calm speed | 0.85 to 0.90 | 0 |
| Backwards into the wall at full speed | 1.35 to 1.42 | 0 |
| Ahead into the wall, calm | up to 0.92 | the next table |
| Ahead into the wall, full speed | up to 1.47 for Class Bot Plus, 1.18 for Tree Lifter, 0.56 for Roller Tube | the next table |
| Back to back into another robot, both at full speed | 1.28 to 1.50 | 0 |

At a wall the position of the hand decides. This is what it feels, in 24 tries for each position, driven with the keys:

| Hand | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Pulled in (`carry`), calm | 0.11 | 0.44 to 0.51 | 0.51 to 0.65 |
| Low (`pickup-block`, `place-1`), calm | 0.60 to 0.65 | 1.02 to 1.17 | 1.02 to 1.11 |
| High (`place-2`, `pickup-cone`, `place-cone`), calm | 0.62 to 0.76 | 1.10 to 1.38 | 1.02 to 1.26 |
| Pulled in, full speed | 0.12 to 0.15 | 0.69 to 0.81 | 0.96 to 1.10 |
| Low, full speed | 0.89 to 1.54, **broken in 24 of 48** | 1.64 to 1.81, **always broken** | 1.57 to 1.65, **always broken** |
| High, full speed | 0.90 to 1.07, never broken | 1.74 to 2.22, **always broken** | 1.57 to 1.89, **always broken** |

At calm speed nothing broke in 504 tries. The hardest of these hits was 1.38, so a Tree Lifter with a high hand comes very close to the limit. At full speed the lifts lose their hand as soon as it is out. So pull it in with the key for `carry` before you come near a wall.

So the hardest crossing of the bumper stays more than a quarter below the first warning, as long as the robot does not hit the wall beside it. Tree Lifter and Roller Tube carry their hand in front of the wheels, and the bars of the lift bend a little.

**Where the limits come from.** They are estimates. Nobody has published at which blow these parts fail.

- **The servo.** It holds 1.1 N.m, about 120 N at the edge of its small gear. During 0.025 s that stops a robot of 6 kg by 0.5 m/s. Below this the motor can hold on, above it the teeth take the blow. So the teeth break in a crash at full speed. In a calm one they hold. We chose 1.4 m/s because of that rule, not because somebody measured it. In version 0.5 the limit was 0.8 m/s. Then we took the motors out of [the bars of the lift](#the-bars-of-a-lift). The bars alone are stiffer, and the hand feels the same crash harder. REV says that a shock load can damage the gears of [this servo](https://docs.revrobotics.com/rev-crossover-products/servo/srs), and sells [new ones](https://docs.revrobotics.com/rev-crossover-products/servo/srs/srs-v1-gear-replacement).
- **The chain.** It does not tear. A chain of this size holds [about 3500 N](https://catalog.tsubaki.ca/viewitems/rs25-through-rs240-chains/rs25-roller-chains), and the wheels slide long before, at about 95 N. But a hard stop can move a motor or an axle in its slot. Then the chain is loose, and [a loose chain jumps over the teeth or falls off](https://game-manual-0.readthedocs.io/en/stable/docs/power-transmission/chain.html). The limit lies between a calm hit at a wall, which a robot should survive, and one at full speed.

**What is simpler than in reality**

- A loose chain only hangs down. A real one can also get caught in a wheel and stop it.
- A wheel without its chain keeps its half of the turning mass of the motor, so it is a little lazy.
- One hit takes one chain at most. What follows within a second belongs to the same hit.
- A hand with two servos loses both at once. The picture shows one of them hanging.
- The broken hand falls open slowly, so that everybody sees it. Roller Tube is different: its rubber band closes the arms, so the load stays inside and cannot get out.
- A repair takes the 5 seconds of a rescue. A real team needs minutes.
- Nothing bends, and nothing wears out from many small hits.

## Looks odd, but is right

- **A robot can end up along the bumper.** Who turns on it, or drives at it very slanted, gets the wheels of one side behind it. The robot then runs along the bumper to the wall. A real one would do this too. At calm and normal pace it turns square by itself, as long as no turn key is down. The way out is to turn on the spot until the robot looks across, and then to drive. After 2 seconds of standing still the match display says so: "Turn to face across the bumper. Then drive."
- **Roller Tube walks.** When a turning roller stands on top of a block, it is a driven wheel. It pulls the tube up to 6 cm along until the block is inside. Then the robot stops.
- **A robot rears up at the wall and backs off.** With the hand raised, the wall holds the robot high up while the wheels push at the floor. That lifts the front. The program then drives back until the robot stands again. With the key still down it drives on with little power. Let go of `W` and drive back. [Why](#how-the-robot-follows-the-keys). It works without one or two chains too: in 144 tries no robot tilted by more than 29 degrees.
- **A robot at a wall stops pushing, although `W` is down.** The wall has thrown it back three times. The program then turns the motors off, or the robot would bounce there without end. Let go of `W` and drive back. [Why](#how-the-robot-follows-the-keys).
- **An arm pushes its robot away.** A hand that is pressed against something keeps trying to reach its position, so the robot can move slowly without a driving key.

## Not checked yet

- Friction and foam values against the real pieces and the real mat.
- A real laptop that is weaker, and other browsers on a real one. [What we know about slow computers](#a-slow-computer).

## Drawing

Plain [three.js](https://threejs.org) with its WebGL renderer. At 1920 x 1080 on the integrated GPU a test scene took 7-9 ms per frame, 14-15 ms with ambient shadows and bloom, and 21 ms with the newer WebGPU renderer. Extra effects are therefore a quality setting.

The marks and the ghost of a drill cost the same GPU 0 to 2 ms per frame, at 1920 x 1080 and balanced quality: 6.4 to 9.7 ms with them. The claw camera of the ramp run pays most. The processor needs less than 1 ms more. In the real app, a whole race against the ghost at automatic quality ran at 60 pictures per second, and the slowest single picture took 33 ms.

**The full hall** may take 1.5 ms at most. We measured its parts on 26 December 2026, in turn from picture to picture, on the same GPU with a 1920 x 1080 window at high quality, which draws 2688 x 1512 pixels. The numbers are medians in milliseconds. Each row adds one part to the ones above it.

| In the picture | Driver | Behind | Above | Claw | From the side, all in view | From high up, all in view | Low at the field, all in view |
|---|---|---|---|---|---|---|---|
| Empty hall | 6.44 | 6.46 | 5.46 | 5.77 | 6.94 | 5.85 | 7.08 |
| Barriers, referee's table, scoreboard | 6.50 | 6.43 | 5.68 | 5.75 | 7.10 | 5.93 | 7.16 |
| People at the barriers | 6.70 | 6.50 | 5.80 | 5.76 | 7.37 | 6.21 | 7.66 |
| Tables of the teams | 6.73 | 6.57 | 5.88 | 5.80 | 7.41 | 6.45 | 7.76 |
| The teams | 6.78 | 6.62 | 5.86 | 5.77 | 7.62 | 6.64 | 7.84 |
| Steps at the wall | 6.80 | 6.70 | 5.93 | 5.80 | 7.83 | 6.78 | 8.07 |
| People on the steps | 6.79 | 6.73 | 5.89 | 5.78 | 7.91 | 6.88 | 8.14 |

So the full hall costs up to 0.4 ms from the cameras of a match and up to 1.1 ms when all of it is in view. At balanced quality it is 0.3 and 0.7 ms. The processor needed 0.1 to 0.2 ms more. Single numbers differ by up to 0.1 ms from one try to the next. In `src/render/world/venue/parts.ts` each part has the most that it cost from any camera. Together these are 1.5 ms, more than any camera pays at once.

After this table the scoreboard moved from the back wall to the barrier, where it fills more of the picture. We measured again on the same day, and the full hall costs the same: up to 0.4 ms from the cameras of a match and up to 1.1 ms with all of it in view. At balanced quality it was 0.3 and 0.8 ms.

Two halves pay no more than one picture, because each of them shows only half as much. At high quality the hall cost both together 0.3 ms from the cameras of a match and 1.1 ms with all of it in view twice.

In the real page at 1920 x 1080 and automatic quality, with a full hall and with an empty one in turn, two runs each:

| Match | Hall | Pictures per second | Slowest picture | GPU | Start of the match |
|---|---|---|---|---|---|
| Against the bot | full | 60 and 60 | 16.8 and 16.9 ms | 7.6 and 8.3 ms | 433 and 318 ms |
| Against the bot | empty | 60 and 60 | 18.1 and 16.9 ms | 7.4 and 7.7 ms | 303 and 315 ms |
| Two players | full | 60 and 60 | 16.9 and 16.9 ms | 7.2 and 7.8 ms | 306 and 192 ms |
| Two players | empty | 60 and 60 | 16.9 and 17.0 ms | 7.0 and 6.8 ms | 273 and 180 ms |

At high quality two players had 60 pictures per second in all four runs, too. The slowest picture took 17.0 ms, and the GPU needed 10.8 and 10.3 ms with a full hall and 9.9 and 8.5 ms with an empty one.

**The menu and the start of a match** pay nothing for the hall, because it is built last, while the menu is open. We measured this on 27 December 2026 in the real page at 1920 x 1080. A script clicked on two modes in turn from the first moment of the menu, and pressed Start a few seconds later. The browser had shown the page once before. There were four starts with a full hall and two with each of the others.

| | Full hall | Empty hall | Version 0.7, which has no hall |
|---|---|---|---|
| The menu is there | 0.11 to 0.14 s | 0.14 to 0.15 s | 0.13 to 0.18 s |
| The first click is answered | 0.13 to 0.18 s | 0.18 s | 0.16 to 0.21 s |
| Longest wait for the answer to a click | 0.08 to 0.13 s | 0.09 to 0.11 s | 0.09 to 0.15 s |
| Longest block behind the menu | 0.06 to 0.08 s | 0.07 s | 0.07 to 0.08 s |
| From Start to the first picture | 0.19 to 0.24 s | 0.23 s | 0.19 to 0.22 s |

- The longest block always came before the field was there. While the hall was being built no block was longer than 0.05 s.
- No picture in the first 3.5 seconds of these matches took longer than 25 ms.
- With the processor slowed down six times, the longest wait for the answer to a click was 0.3 s while the hall was being built, and the same with an empty hall.
- Whoever presses Start in the moment in which the menu appears waits for the hall, too: 1.2 s until the first picture, and 0.7 s with an empty hall. This is one start each.

**Memory.** A full hall needs about 6 MB more: 37 MB instead of 31 MB, counted after the browser had cleaned up. The hall is built once and stays the same through all matches.

**Two halves.** Both pictures are drawn into the same window, one after the other. The shadows are drawn only once for both. The small picture of the hand is a third one, and it is drawn only while a hand is at its container.

Measured on 26 December 2026 in a visible Chrome window on the same laptop, plugged in and without the battery saver. In the real page, with physics and display, two robots drove for 6.5 seconds in each run:

| Players | Window | Quality | Drawn pixels | Pictures per second | Slowest picture |
|---|---|---|---|---|---|
| Two | 1920 x 1080 | automatic | 1920 x 1080 | 60 | 17.1 ms |
| Two | 1366 x 768 | automatic | 1366 x 768 | 60 | 17.1 ms |
| Two | 1920 x 1080 | high | 2688 x 1512 | 60 | 17.1 ms |
| Two | 1920 x 1080 | fast | 1366 x 768 | 60 | 17.0 ms |
| One | 1920 x 1080 | automatic | 1920 x 1080 | 60 | 17.2 ms |

An earlier run of the first row had one picture of 18.3 ms.

A test scene without physics and display, in the same window, shows what the GPU needs at automatic quality, and that the quality never stepped down. The numbers are the middle of all pictures of a run:

| Picture | GPU |
|---|---|
| One player, before there were halves | 6.2 to 6.3 ms |
| One player, now | 5.6 to 7.0 ms |
| Two halves, 1920 x 1080 | 5.8 to 8.7 ms |
| Two halves, 1366 x 768 | 5.4 to 5.5 ms |

A small picture that is open costs about 1.5 ms more, measured without a window.

GitHub Pages cannot send the headers that multi-threaded WebAssembly needs, so nothing here depends on threads.

### A slow computer

A step of the physics must never get longer, or the pieces would behave differently. So a computer that is too slow plays the same match in slow motion. The clock counts steps, so nobody loses a second, and the display says so.

We have no old laptop, so we make ours slower. Chrome runs the page at a quarter of its speed, and the worker with the match waits three times as long as it has worked. In each run a player drives against the Champion bot for about 20 seconds, with sound, in a window of 1366 x 768 at automatic quality. Four runs each on 27 December 2026:

| At a quarter of the speed | The worker waits for the page | It goes on by itself |
|---|---|---|
| Share of the time in which it works | 67 to 71 % | 90 to 100 % |
| Speed of the clock | 58 to 71 % | 70 to 92 % |
| Pictures per second | 45 to 51 | 38 to 47 |
| From a key to its picture, in the middle | 0.10 to 0.12 s | 0.12 to 0.15 s |
| From a key to its picture, at worst | 0.26 to 0.40 s | 0.42 to 0.75 s |

Before, the worker took a few steps and then waited for the next message of the page, and the page was busy drawing. Now it goes on with the keys that are held, and the next picture shows how far it has come. Every step and every decision is the same as before. The price is that a key sometimes waits until a few steps are done.

All runs but the first two of the old way had the same field. The first two of the new way came before a last small repair. The numbers differ so much because the notebook itself was not equally fast in all runs: for one step it needed 2.0 to 3.0 ms. The clock runs at full speed when a step takes at most 8.3 ms. One more run of the old way reached only 29 %, because something else kept the notebook busy.

One run each with the new way:

| Speed of the computer | Match | Speed of the clock | Pictures per second | From a key to its picture, in the middle |
|---|---|---|---|---|
| Half | against Champion | 96 % | 58 | 0.09 s |
| A quarter | alone | 89 % | 37 | 0.15 s |
| An eighth | alone | 59 % | 18 | 0.29 s |
| An eighth | against Champion | 33 % | 12 | 0.39 s |

**Which computers are that?** Our notebook has an Intel Core Ultra 7 255U. In [PassMark's test of a single core](https://www.cpubenchmark.net/compare/3683vs4227vs5157/Intel-Celeron-N4020-vs-Intel-Celeron-N4500-vs-Intel-N100) it has 3634 points, an Intel Celeron N4020 has 1122, a Celeron N4500 1253 and an Intel N100 1879. So a quarter is a little less than the cheapest school laptops of 2020 and 2021, and one with an N100 has about half of our speed. What this does not show: their graphics are much weaker than ours, and an N4020 or N4500 has only two cores for page, match, sound and everything else.

**The memory of the strategy lab.** Every worker there has an engine of its own, and three of them stay so that their matches can be watched. Since they go when you leave the lab or start a match, a match after a comparison needs 421 MB and not 945 MB. That is one run each.
