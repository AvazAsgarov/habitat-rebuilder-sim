# Simulator design

What the simulator does, and why it does it this way. Some things have a document of their own:

- [the rules of the game](../competition/rules.md), and [how we read them](../competition/rule-interpretations.md) where they are not clear
- [the three robots](../robots/robots.md), and what an automatic driver reached with them
- [the physics](physics-notes.md), and where it differs from reality
- [the map of the code](../../AGENTS.md#map)
- [what works, and what is missing](../status.md)

## Goals

A team that prepares for the GENIUS Olympiad 2027 has no robot yet. The simulator lets the students practise the game at home, learn the penalties, and compare robots before they cut metal. So these come first:

1. **True to the rules.** Every size, point and penalty has a source, and one place in the code.
2. **Real physics.** Motors turn wheels, and the wheels grip the floor. Friction holds a piece. Nobody adjusts a robot to make a prediction come true.
3. **Learning.** Every penalty names its rule and its price, and can be watched again.
4. **Open a link and play.** No install, no account, and 60 pictures a second on a laptop with integrated graphics. On a slower computer the picture gets coarser by itself.
5. **Easy to extend.** A new mode, robot or driver is a new file or folder and one line in a list.

It is not an official GENIUS product: there is no logo and no poster art, and the page says "unofficial". There are no accounts, no server and no personal data. The bots do not cheat: they have the robots, the motors and the rules of the player.

## How it is put together

A web page in TypeScript. [three.js](https://threejs.org) draws, and [Jolt](physics-notes.md#engine-jolt) computes the physics in a worker beside the page. We could have used a game engine, but then the download is large and nobody can review the scene files. A desktop program would need an install on every laptop.

The physical world knows nothing about the picture, so a match can run without a screen. That is how we test rules, measure robots and compare plans.

**The menu loads first.** It answers before the field is there, because the 3D view is two thirds of the code and has to be built on the graphics card. Its file is on its way while the menu is being built. Then the page builds the view in portions with short breaks, so that a click is answered in between. For that, whatever is large is built in steps (`src/render/steps.ts`): the hall, the frame of a robot, the letters of the signs. And before the first picture only a few things at a time go to the graphics card. Meanwhile a small still picture lies behind the menu: the same place in the same light, still without a robot. The field then comes in its place, and nothing jumps. [How it is made](films.md#the-picture-before-the-field). The physics comes last, while somebody still reads the menu, so the first match does not wait for it. Whoever presses Start earlier sees "Setting up the field". So the menu may import nothing from `src/render` but its types and `menu-view.ts`: a few numbers that say where the field will be. The pages of the menu wait too. Each is drawn when somebody opens it, because all of them after every click made each click slow. We measured it on 27 December 2026 in Chrome with the processor slowed down six times, in five starts, with a click every 0.2 seconds from the first moment on. The latest answer of a start came after 0.21 to 0.57 seconds. Before, that was 0.73 to 1.16 seconds. The price: the robot came 0.7 and 1.6 seconds later than before, in the two starts of each that we compared. At normal speed nothing changed: only a click in the first half second waits up to 0.4 seconds, while the browser opens the graphics card. The pages under Think need no field at all. `tests/first-load.test.ts` adds up what is sent: at most 300 kB before the menu can be used, and 3 MB for the whole game without its films.

**How a match begins.** The display, the clock and the keys come together with the first picture of the match, however long a slow computer needs for it. The physics waits too. A key that is held at that moment drives from the first step, and one that was only tapped before does nothing. `Escape` is not lost: the match then opens in its pause menu. The same robots once more start at once, because the graphics card has drawn them already.

## Driving

- **Keys.** `W` `A` `S` `D` or the arrow keys drive. One key moves the hand to a ready position, such as "pick up a block", and one grips and lets go. On Hard there are no ready positions, and every joint is driven by hand.
- **Blue or red.** The settings let one player take either side. Everything follows: cameras, hints, result, replay. Blue always stands on the left of the screen, as on the field. The best run of a drill drives along as its mirror image.
- **Start direction.** The rules let a robot look in any direction at the start. The settings offer two: toward the containers and toward the nursery. The other two look at a wall. A drill keeps its own start, because its stars belong to it, and the bot always looks at its containers.
- **Rescue.** A robot that is stuck can be lifted with one key, for the price of P-TOUCH. [The referee](#the-referee) says where it goes on. Inside the own Starting Plot it is free, and the hints say so. As long as it takes, two hands hold the robot, with sleeves in the colour of the team. They belong to the picture alone: nothing can touch them, and the time of the match says when they are there (`src/modes/rescues.ts`).
- **Breakdowns.** With this setting a hard crash breaks a chain or the servo of the hand, and a softer one gives a warning. The robot drives on with what works, and a rescue repairs it. The display says what is lost and whether a repair is worth it: one missing chain is not worth 50 points, a broken hand is. The bot decides by the same rule. The setting is off at first, so no beginner meets it by surprise. [Limits and reasons](physics-notes.md#what-a-hard-hit-breaks).

**Four cameras,** and `C` goes from one to the next: the place of the driver outside the field, behind the robot, above, and at the claw. The way between them is a walk round the robot, so the eye never loses it. A drag or the wheel takes the camera into the hand, and `C` gives it back.

- From the driver's place the robot hides its container exactly while it sets something down, as in the real match. So a small picture opens in the lower corner and shows the hand from the side. The large picture stays still: a camera that moves by itself takes away the feeling for where things are.
- The camera behind the robot goes to the side at a container, towards the middle of the field, where no wall is in its way.
- The robot always stands in the part of the picture that score, messages and keys leave free. From above that part holds the whole field.
- The card of a penalty stands on the right for both teams, low and wide, because the field begins right below it. On the left it would cover the containers of the blue robot.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="../media/cameras.jpg"><img src="../media/cameras.webp" alt="The same moment from the place of the driver, from behind the robot, from above and from the claw" width="100%"></picture>

### Two people, one keyboard

- **Against each other.** Each has a robot, a level of help, a speed and a camera of their own, in one half of the picture. The first player sits on the left and is blue. In the first match of two both begin with what this player has when playing alone, so that it is fair. As soon as one of them has more speed or other help, the page says so beside both names, and the result names both speeds.
- **As a crew.** One drives, the other one has the arm and the claw. [The rules allow two controllers](../competition/rules.md). It is a choice in free practice, in the solo match, in the match against a bot and in the tournament.

| | On the left | On the right, Arrows | On the right, Letters |
|---|---|---|---|
| Drive | `W` `A` `S` `D` | arrow keys | `I` `J` `K` `L` |
| Drive slowly | left `Shift` or `Z` | `/` | `'` |
| Grip and let go | `Space` | `Enter` | `P` |
| Ready positions | `1` to `6` | `7` `8` `9` `0` `-` `=` | the same |
| Arm down and up by hand | `Q` `E` | `[` `]` | the same |
| Hand down and up by hand | `F` `R` | `;` `'` | `.` `/` |
| Camera | `C` | `O` | left arrow |
| Rescue, held for half a second | `T` | `M` | `B` |

`H` shows the keys, `V` opens the replay, `Y` switches the sound and `Esc` stops the match, for both. The list of penalties is on `L`, and with the letters on `G`. In a crew the driving keys of the operator move the arm and the hand, because the fingers lie there anyway.

Why these keys:

- The left player has the keys of a single player, so nobody has to learn them again.
- A key is a place on the keyboard and not a letter. It stays where it is on an Azerbaijani, Turkish or Russian layout. No key belongs to the block of numbers, which small laptops do not have.
- Only the left `Shift` is used. When both are down and the first one goes up, Windows does not say so, and one robot would stay slow because of the other player. Holding the right one also opens a question of Windows. `Shift` pressed five times does that too, so whoever taps it often takes `Z`.
- With two people there are many keys to hit by mistake. So a rescue is held for half a second, and whoever lets go earlier pays nothing. No key that anybody holds lies beside it on the right side, except the long space key.
- `M` is a rescue for two, so `Y` switches the sound: no key that anybody holds lies beside it.
- `Backspace` lies beside `=`, which places the cone. So a crew goes back in time only from the pause.
- `Tab` lies beside `Q`. In a match it does nothing, or one slip would lead out of the page and stop both.
- With `Ctrl` the browser keeps `W`, `T` and `N` for itself, and no page can change that. So it asks before it closes the page while the clock runs.

`src/control/key-sets.ts` holds the sets, and a test measures all of this on the drawn keyboard.

**Keys that get lost.** Many keyboards report only some keys when several are down. It depends on their wiring, and no page can find out without trying. So before their first match both hold the keys of a slow curve and of the claw at the same time. The page shows what arrives, names what got lost and offers the other set. When both sets lose a key, a second keyboard on USB helps, or one robot together: a crew holds fewer keys at once. `src/control/key-check.test.ts` tries both sets on the wiring of a real laptop, as the Linux kernel lists it: the arrows lose a key there, the letters do not.

The check asks for `Space`, `Enter` and the arrows, which press a button on every other page. So there a button answers a key only if somebody has come to it with `Tab`.

**Choosing.** Both choose at the same time, each with the own driving keys, and say "ready" with the key for the claw. So nobody has to wait for the mouse.

**Two halves.** The clock stands in the middle, for both. Each half shows only what is about its own robot. A window below 900 pixels has no room for that, so the match waits in the pause menu, which asks for a wider one.

**What a crew says out loud.** Five calls are enough. Each one lets the other person do something that would go wrong a moment earlier:

| Who | Call | Then the other one |
|---|---|---|
| Operator | Stop! | stands still |
| Operator | Got it! | drives off |
| Driver | Bumper! | brings the arm up |
| Driver | In place! | goes down and lets go |
| Operator | Free! | backs away |

On Easy the display shows the call that comes next. The calls are our own idea, not a part of the rules.

**What counts.** A match of two people is in the list of results, but it is never a best score and proves no step of the learning path: those are about one person. A crew can go back five seconds, two friends cannot, because it would take points from the other one.

A crew is one pair of hands: the page joins the keys of both, and the physics does not know the difference. `src/app/crew.test.ts` plays one match twice, by one player and through the keys of two.

## The referee

The display shows two numbers: the score if the match ended now, and all points that are lost at this moment. So a loose piece counts there as well, until somebody picks it up. What was earned, minus the penalties, is always the score.

**Whose side is it?** The official tape only divides the planting area, so the simulator uses these zones:

| Zone | Belongs to |
|---|---|
| Planting area and bumper, left of the line between the two tapes | blue |
| Planting area and bumper, right of that line | red |
| Side lane and Starting Plot on the left / right of the nursery | blue / red |
| Shared Nursery, tape included | nobody |

They say who pays for a loose piece. A robot may go 3 in farther than the line: it may touch both tapes, and only the mat behind the opponent's tape is closed to it. On the bumper the same edge goes straight on.

**How the pieces start.** Blocks lie flat and cones stand upright, at random places inside the nursery's tape, at least 2 cm apart. That is how the published practice videos of 2027 show them.

| Rule | How the simulator decides | When it can count again |
|---|---|---|
| S-BLOCK1, S-BLOCK2, S-CONE | At the end, the piece is not in the closed hand of its own robot, stands upright, and rests on the container floor, on one block, or on two stacked blocks | |
| S-TREE | Two blocks and a cone, all upright in one stack. At most two stacks per container earn points | |
| P-WALL | At the end, a piece in a container touches its wall. Each piece counts once | |
| P-TREE | At the end, a piece of a tree that earns points touches a piece that is not part of it. A piece that may have fallen from the only tree in the container is free. Each pair counts once | |
| P-LOOSE | At the end, a piece lies on the team's side, outside a container and not held by the robot. It is free when the other robot brought it while the own one stood still: that one touched it last, itself, through other pieces, or with the parked robot that it shoved along | |
| P-HELD | When the clock has run out, the robot holds a piece, and its drivetrain is not completely inside the nursery. Held means the same as for P-CARRY. A piece that stands on a stack in a container is put down, also in a closed hand. During play the score does not count it, but in the last 30 seconds the counter "Carrying" shows the price | |
| P-CROSS | Any part of the drivetrain is over the mat behind the opponent's tape or over the opponent's lane, or a wheel stands on the opponent's half of the bumper, and its own wheels brought it there. A robot that was moved there has 2 seconds to drive back | after it has left and is 10 cm back from its deepest point |
| P-CARRY | More than 3 pieces are held for a quarter of a second. Held means: carried by any part of the robot, or resting on a piece that is, and by nothing else. A piece that scrapes over the ground is not held, the pieces above it are | after the robot has let go of enough pieces |
| P-FIELD | More than 3 loose pieces lie on the team's side for a whole second. At the end nobody waits for the second. Pieces that the other robot brought are free as above, and held pieces do not count | after the number has been 3 or less for a whole second |
| P-HIT | The robots touch, and just before that the parts that meet were closing in. The robot that brings more of that speed is charged; if both bring about the same, both are. A robot is charged too when it moves the other one 5 cm, unless the other one started it | after 1 second without contact, or at once when the two were clearly apart and one runs into the other again. That does not clear whoever was guilty before |
| P-TOUCH | The player asks for a rescue. After 5 seconds the robot stands upright at the nearest free spot on its own side, before the obstacle, 30 cm away from the other robot where there is room, and always where it can drive off, if there is such a place. It keeps what it holds. It is not a ride home | each rescue |

The official text gives no numbers for most of this. These are ours, from `src/rules/limits.ts`:

| Limit | Value | Why this value |
|---|---|---|
| A piece is upright | within 10 degrees | our estimate of what a referee calls upright |
| A piece stands on a block | gap of at most 3 mm at the lowest point of its base | the physics lets resting pieces sink into each other by about 0.5 mm; the rest is reserve |
| A piece is between the fingers | at most 20 mm from the middle of the closed hand, seen from above | the pads reach 21 mm to each side, so a piece they touch from outside is farther away |
| Too many pieces carried | for 0.25 s | a piece that bounces past does not count |
| Too many pieces loose | for 1 s | a referee has to look over a whole side and count |
| Border | more than 1 mm over the line, at the bumper the middle of a wheel; the next crossing counts once the robot is 10 cm back from its deepest point | hides rounding, and a robot that trembles on the line pays once. 10 cm are a hand's width |
| Hit | closing at more than 0.15 m/s, the highest value in the last 0.1 s before the touch | a tenth of full speed. The physics brakes two robots a few steps before their contact shows |
| About the same speed | the slower robot brings at least 80 % of the speed of the faster one | our estimate: nobody can see a smaller difference |
| Push | 5 cm | more than a robot shifts by accident, less than any real shove |
| Pause between two pushes | 1 s without contact | one long shove is one mistake |
| Clearly apart | 5 cm more room than at the last touch | one crash alone does not get there. In 384 crashes the two bounced at most 9 mm before they touched again, and rolled at most 4 cm apart when the driver let go of the keys. Once two that both drove on slid past each other |
| Shoved along | faster than 0.05 m/s while its own wheels do nothing | its own arm moves a parked robot at most half as fast: 0.026 m/s, measured with all robots |
| Free to leave | 0.5 s without contact | until then, whoever did not start it may push itself free |
| A claw closes on the other robot | it touches within 0.5 s after the order | then its robot has started it |
| Who moves a robot | its own keys have to explain half of its way in the last second | over a second, hammering on the keys adds up to nothing. At each single moment it would look like driving |
| Rolling on | 0.5 s | measured: from full speed our robots stand still after 0.42 to 0.47 s |
| Turning | a robot's middle may swing round its front axle | a robot turns about the axle with the grip wheels. The referee takes its place from the wheels of each robot: 13.65 cm in front of the middle |
| What a drive can do | 1.5 m/s and 6.5 radians per second; less when the driver asks for less | a little more than our robots [reach on the mat](physics-notes.md#how-fast-the-robots-are). Down from the bumper they are faster for a moment, and that blames nobody: their keys only have to explain half of their way |
| Way back after being pushed over the border | 2 s from the moment when its wheels work, and the front axle at most 5 cm deeper | enough to stop, turn the wheels round and leave |

The simulator cannot judge intent, so it never disqualifies. From a robot's second hit on, it warns that a real referee might: on the card of the player's own hit, and in the result for both teams.

**When the score on screen changes.** The referee counts 20 times a second, and that number trembles: an opening claw still touches a block for a moment, or a fallen cone bounces against a tree. So a gain shows once it has lasted for a quarter of a second, and a loss after half a second. Everything that happens to one stack in that time is one change: a tree set down in one go shows as one +140. Penalties during play show at once. The number on screen may be late, but the referee really gave it. At the end of a match nothing waits any longer, and the result is always the referee's own count.

**What the field shows when points change.** The number appears at the place where it happened, and each place tells one story: a tree that falls ends its own plus, and everything the fall costs adds up in one number. A loss that is put right, such as a piece picked up again, is struck through with a tick. It is not a plus, because nobody earns points by dropping a piece first.

**What the display says during a match.** One thing at a time. Points that the player lost come at once, the costliest first, in red. The bot's penalties are one quiet line. A tree that fell is announced after a second, because a tree may only tremble. What to do now stands right above the keys, away from the containers. The keys themselves stay until the first match was played to the end. After that `H` brings them back, and the browser remembers the choice.

## The result

**What decided a match.** The result compares both teams by trees, single blocks and penalties, where all penalties together are one cause. The fewest causes that make up the whole margin decided the match: without them the winner would not have won. A cause below a quarter of the margin stays out, such as 20 points for a wall after a defeat by 580. After a defeat it always names the player's own penalties from 100 points on.

**Why the bot had more trees.** After a defeat by trees, one sentence compares how both robots worked. It names the first cause that fits: nothing was brought, pieces did not become trees, less on every trip, a long time of standing, a slower trip, or fewer trips. `src/ui/logic/work.ts` has the order and the limits.

**What to try next.** One order, never a list. Mistakes come first when all of them together cost at least as much as a finished tree, or lost the match. The advice then names the one that cost the most. Without an opponent, the points that were earned and the points that were lost stand below the score. After a defeat the next is what makes up for the cause above, such as "Try Normal speed", with a button that plays the next match with it. Otherwise it is one more tree, up to what our automatic drivers reach with the same robot. When a match has finished a step of the learning path, the advice is one short line below it.

**The last keys of a match.** `Space` and `Enter` move a claw, and on a page they press a button. Whoever still plays when the clock ends would start the next match before anybody has seen the result. So the buttons of a page that comes by itself listen only when it has been on the screen for a second and all keys have been quiet for a second, or after three seconds at the latest. A page that somebody asks for waits for a quarter of a second. `src/ui/logic/quiet.ts` has the rule.

A match against the bot that somebody stops early has no winner and does not count.

## Replay, and going back

**The replay** opens on the player's last mistake, because that is the question in the player's head. It begins two seconds before the decision and stops at it. A card names the points, the rule and the reason. Whoever plays on sees what became of it. When the replay closes, the match stands where it stood.

The list holds every penalty, every finished tree, every tree that fell and every new leader, each in one scene only. What the referee counts only at the end, such as a piece at a wall, is in the list if nobody put it right. In a drill it holds only penalties. A scene of a rescue goes on until the hands have reached the robot.

**The spot.** At the decision the picture shows where and why, before anybody has read the card:

- **Light.** Everything steps back into the dark, except the things that the rule is about. What the rule counts has a yellow line round it, what it touches a white one. A finished tree and a new leader are green.
- **Ring.** It closes round the point where two things touch, worked out from the shapes that the physics uses. Where nothing touches there is no ring.
- **Border.** For a robot on the wrong side, a line lies on the border that it crossed, also over the bumper, where no tape shows whose half is whose.
- **Numbers.** Too many pieces in a hand or on one side are counted: 1, 2, 3, 4.
- **Close-up.** The first camera of every scene looks at the spot from nearby. For 144 places round it the picture counts what is hidden from there, and the best place wins. Of several good ones it takes the one where left and right are as the drivers see them.
- **Looking around.** The mouse, or `W` `A` `S` `D` with `Q` and `E`, leads this camera round the spot, past robots and pieces and never through them. `C` changes to the four cameras of the match.
- **Slow motion.** Everything is drawn between two saved pictures, chains and gears included, so also one eighth of the speed is smooth.

**Going back.** `Backspace` leads to the last kept second that is at least five seconds old. Then the world stands still for one second, so that the player finds the keys. Such a match is practice: it is never a best score, and on the learning path it proves only the first three steps: over the bumper, a block, a tree. The key itself names this price before the first press. Nothing asks "are you sure?", because going back has to be as quick as the mistake.

So everything that a match remembers has a `save()` and a `restore()`: the world, the referee, the score, the driver, the hints. Save them always together, because the memory of the referee contains match times. `src/modes/rewind.test.ts` looks into every object of a match and names what was forgotten.

## The bot

The bot is a driver like you. It presses the same keys, and it knows only what a player can see. [The robots](../robots/robots.md#the-bot) tells what its three levels reach and how they differ.

**What it does next.** `plan.ts` lists what it could do: take a piece, set down what it holds, or carry a loose piece away. `errands.ts` finds the places on the field for it, and `ways.ts` searches the way. One number compares them all, in seconds: the drive, what may go wrong on the way, and how much less a thing brings than the best one.

**When nothing works.** The longer it has no success, the more trouble it accepts: a way through loose pieces is better than no way. When it cannot turn any more, or has stood for 15 seconds, it asks for a rescue. If no robot has moved since the last one it does not ask again: the next one would change nothing. In the last 25 seconds a rescue is not worth its points. When it has not moved for 5 seconds, it tells the match why: a rescue comes, it is stuck, or it has finished. The display says that in one line, but a hint for the player's own robot comes first.

**The end of the match.** A piece in the hand costs 50 points when the time is over. So it takes only what it can also deliver in time. When there is no time left for a second try, a load that it cannot set down goes back into the nursery. With nothing left to do the bot drives back to its start.

**Keeping its distance.** As long as it holds a driving key, the bot asks where the robot would stop if it let go now. When that is less than 4 cm away from the other robot, it lets go. Three things make this way longer: the speed, the power that the motors still have while the robot is getting faster, and in a fast turn the wheels that slip. For a robot that comes here anyway it does not stop far ahead, because that would not help. And whoever is being pushed may push itself free.

**Pushed at a wall,** it looks for a way out first, and pushes itself free only when it finds none.

**With a whole tree in its claw,** Tree Lifter holds the slow key over the bumper, as the app tells you to. Alone on the field that costs it about 60 points, because it often lacks the seconds for the eighth tree. It does it all the same: the bot should show what the app teaches.

### How we chose its rules

You need this only when you want to change the bot. A rule that nobody can notice makes it harder to read. So we took the doubtful ones out, one at a time, and let the Champion bot play 72 matches each against robots that push and ram it, always with the same pieces. With all rules it got -165 points on average.

| Rule | Difference without it | What we did |
|---|---|---|
| It sees beforehand where the other robot could shove pieces onto its side | -111 ± 60 | It stays |
| It looks for a moment at the start before it drives across the field | -103 ± 83 | It stays |
| With a robot after it, it expects more loose pieces | -87 ± 48 | It stays |
| It pushes back when the other robot holds it | -21 ± 60 | It stays: without it there were 108 rescues instead of 57 |
| It leaves pieces alone that the other robot is about to take | -10 ± 50 | It is gone |
| It searches a way out of a tight place with many short moves | -20 ± 25 | It is gone |

- **None of this is proven.** The number behind ± is the standard error, and no difference here is twice as large as that.
- **The bot has changed since.** The table came with [pull request 144](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/144), in December 2026. How the bot plays today is [in the robots](../robots/robots.md#the-bot).
- **Pushing itself free at once** brought 63 ± 43 points less in 144 matches ([pull request 205](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/205)). So it looks for a way out first.
- **One riddle is left.** Alone with Tree Lifter the bot of version 0.5 got 1093 points in 24 matches, and the one of 0.6 got 990. The slow key explains 60 ± 17 of them. For the others we have found no reason.

## Modes

The home screen shows them under three words. Each has at most four entries, so everything stays in view on a small notebook, however many ways to play there are. A test looks at windows from 360 to 1080 pixels high, with every mode chosen and every step on the yellow button. Before the first step is done, one sentence below the title says what the game is about.

| | Mode | What the student does | What it teaches |
|---|---|---|---|
| Play | Free practice | No clock, no opponent | The controls |
| | Solo match | 3 minutes alone, against the own best score | A whole match |
| | Full match | 3 minutes against a bot or a friend | The real thing |
| | [Tournament](#tournament) | Five matches in a row, as at the finals | Steady results |
| Train | [Precision](#drills) | Builds a tree beside a finished one in the same container | Avoiding the -20s |
| | [Ramp run](#drills) | Takes a full load over the bumper and back, against the own best run | Driving with a load |
| | [Nursery rush](#drills) | Collects a tree before the bot does | Picking up fast |
| | [Last 30 seconds](#drills) | Starts from a prepared situation and has to finish well | Deciding what is worth doing |
| Think | [Be the referee](#be-the-referee) | Watches a match and calls the violations | Knowing the rules by sight |
| | Compare robots | Reads what each robot reached, and what each mistake costs | Which robot to build |
| | [Strategy lab](#the-strategy-lab) | Lets a bot play whole matches with three building orders | Which plan suits which robot |
| | [Rules](#the-rules) | Looks up what brings points and what costs them | The rules, and what they leave open |

**The learning path** ties them together: fourteen steps, from the way over the bumper to a win against Champion and a whole tournament. Each has a target in one mode, and the large button on the home screen starts the next one. A match that is started for a step shows one line under the clock: what to do now, and with which keys. What is done follows from the results in the browser, whichever mode they came from, so nobody who has carried a piece over the bumper is asked to do it. Nothing is locked. A result that leaves a step open says what was missing: `lacks` in `src/progress/path.ts` is the one list of that. [The plan of phase 4](../plans/2026-12-24-phase-4-training-ground.md#the-learning-path) has the reasons for the order.

### The first three steps

Get over the bumper, place a block, finish a tree: somebody who plays for the first time has read nothing yet. So the line above the keys leads them by the hand, and only there. From the fourth step on the player knows the moves.

- **The goal comes first,** for four seconds, or during the countdown where there is one. Then follows one move at a time, with its keys: "Drive to a flat block and take it" and the three keys for it. A line never changes back and forth: it has to be right for a moment before it is shown.
- **The next move follows from what is there,** and not from what was said before: what is in the hand, the highest open stack in the own containers, a set that already stands in the nursery, and loose pieces on the own side (`src/rules/building.ts`). So it goes on after a mistake, after a rescue, and when somebody builds in another order. In the nursery it follows the recipe of the robot. Class Bot Plus stacks in the container, the two others in the nursery.
- **An empty crossing gets an answer:** "Now with a piece." Nobody has to guess why nothing happened. A piece that fell out on the way and is picked up behind the bumper does not count yet: "Take it back, then carry it over again."
- **A hand that closes on nothing says so** for two and a half seconds. That is the first mistake of everybody. The words follow from how high the hand was, from what it had held before, and from the robot: the ring lies on a piece for a claw and around it for a tube. On the level "Hard" there is no ring, so the line does not speak of one.
- **Nobody is sent off with a low hand.** A tube holds a block as soon as it closes, and then the line first says "Lift the hand". Otherwise the hand would hit the bumper.
- **A loose piece on the own side** costs 50, so it comes before the next piece of the tree as soon as the hand is empty. A block goes into a container. A cone or a block that the tree does not need goes back into the nursery. A piece that has fallen over is hard to take: Roller Tube gets hold of such a cone only from a few directions. So after one miss the line goes on with the tree, and only the board still shows the price.
- The words live in `src/ui/logic`: `goal.ts` for steps 1 and 2, `first-tree.ts` for step 3, `slips.ts` for mistakes. The physics only says what is there.
- A test plays all three steps with every robot, by a driver who knows nothing but the line on the display (`src/modes/testing/newcomer.ts`). It crosses empty once, misses once and loses a piece on the way. What the line forgets to say does not happen.

### Drills

A drill has one number that can get better. It ends as soon as that number is final or can no longer be reached, says why in one sentence, and never leaves a student waiting for a piece that no robot can pick up. With the setting "Breakdowns" it also ends when a crash breaks something, and such a run does not count. `Backspace` starts a drill again, but not before a finished run is counted.

**Precision** measures the smallest room that any piece of the new tree had, when it came to rest, to a wall or to the tree that stood there before.

- One tree stands in the container from the start. The best place for the second has the same 32 mm of room on all four sides, so being wrong in any direction costs something.
- Only three pieces wait on the mat. A fourth on the own side would cost points.
- While a load hangs over the container, the rulers show the room that it will have once it stands. Most hands swing on their way down, and the rulers already count that.
- The display says one move at a time, with its key. A test plays a driver who does what it says, in the moment it says it, and has to earn two stars with every robot.
- A piece that was let go from more than 3 cm up is a mistake of its own. Then the result names the height and not the side with the least room.
- A touch is worth 0 and ends the drill, as it would cost 20 points in a match.
- Every run starts in the camera behind the robot, because from the driver's spot the rulers are too small to read.

**Ramp run** measures the seconds from the start line in the lane beside the nursery, straight over the bumper to the turn line 30 cm behind it, and home over the start line.

- The run begins with the full load in the hand. Fetching it would take a learner three times as long as the run itself, and that is what the nursery rush trains.
- The turn line lies straight ahead on purpose. A driver who stops there a quarter of a second after seeing it rolls on for 70 cm at full speed. Straight ahead those 70 cm end before the containers, along them they would end over the border.
- Behind the turn line the display says "Turn round on the spot!". Between the wall and the border there is no room for a curve.
- The clock stops when the robot is home and its hand points there, to 45 degrees. In a match it has to turn round, too, before it can take the next piece. So driving home backwards is a second way and no short cut.
- A lost piece, a penalty, a rescue, or a way back before the turn line ends the run without a time.
- The own best run drives along as a ghost. It starts when the student crosses the start line.

**Nursery rush** measures the seconds until the student has a full set at home: two blocks and a cone, the pieces of one tree. The bot has the same task on the chosen level. If it is first, the run has no time.

- Home is the planting area behind the bumper. A piece counts there once it stands upright, or once the robot has brought it across in its hand. So a robot that carries one piece drives three times, one that carries three drives once.
- There are four steps: three pieces, and all of them at home. The board and the result count the same four.
- A step is done for every useful piece in the hand or at home. The bot is counted in the same way, so the student sees it coming. A piece that falls over takes its step back.
- A penalty or a rescue ends the run. Ramming the bot must never be a way to win.

**Last 30 seconds** measures the points that the student wins or loses in the last half minute, compared with leaving everything as it is.

- The line above the keys names the situation and the task: "Decide what brings most." It never says what that is.
- First come the prepared situations, such as a missing cone, two penalties at once, or a tempting new tree that takes too long. They are plain data in `src/modes/last-seconds/situations.ts`: what stands where, what the robot holds, the choices, and one sentence that says why the first choice is the best. After them come new situations from a seed. There only the best choice was tried. The learner wins its points in more than three of four runs, with every robot at every speed, and a test checks that.
- Every loose piece is in the first picture of the camera "Driver", and the robot hides none that lies in the nursery. A test checks that.
- The match has gone on before, so what happened then costs nothing now.
- A piece that ends on the side of the other team wins nothing, and such a run gets two stars at most. The result says that a real referee may send the team out for it. The score of a match does not do that, because our referee cannot see what somebody wants ([reading 37](../competition/rule-interpretations.md)). But here it would be the cheapest way out of a full field, and nobody should learn that.
- Signs stand over the field. Red ones say what a place costs now, white ones what one more piece would earn there. They show what is at stake and never what to do. The stars stay away until the end, because they would give the answer. Where loose pieces lie so close that their signs would cover each other, one sign speaks for all of them: "3 × −50". A sign that finds no room near its place is left out until there is room again, because farther away it would speak of something else. The one next to the robot goes first.
- The robot may start with a piece in its claw. Before the clock starts it closes the open hand around the piece and goes up, so the claw really holds it (`src/modes/start-holding.ts`).
- The points are always those that would count if the match ended now. So a piece in the claw costs its 50 from the first moment. To lift a loose piece wins nothing, only a good place for it does. A sign and a sound tell that the 50 are saved when the piece is in its place, and not when the claw lifts it, as in a match.
- The clock is the only end. Whoever has decided to do nothing more can end the run in the pause menu.
- The result lists every choice with its points, and the player among them. A choice brings what the learner reaches in three of four runs with this robot at this speed. So the list never promises what a careful student cannot do in time. The sentence above the list counts in the same way, against leaving everything as it is: a loose block "saves 50" when it is moved, because "it costs 50" would be a price beside gains. Every run stands in `src/modes/measured-drills.json`.
- The next situation is the one with the fewest stars at this robot speed, and never the one just played.

**The display of a drill** is made for one glance: what to do now above the keys, the number in the middle, the steps on the left, and on the right the stars that this run can still earn. Below the number stands how far the run is ahead of or behind the best one. It compares the way that is done, not only the times (`src/app/race.ts`).

**The best run** of every drill, robot and robot speed stays in the browser, with its stars and the way of the robot. When the physics, a robot, a course or a rule that a drill counts with changes, `EDITION` in `src/replay/edition.ts` gets a new number. Then the old runs stay visible, but nobody races against them, and the first new run takes their place.

### Stars

They come from measurements, never from a guess. `npm run measure` lets [the automatic driver](../robots/robots.md#measured) play each drill with each robot at each robot speed and writes the results into `src/modes/measured-drills.json`.

| Stars | Who reaches them |
|---|---|
| One | The learner, in seven of eight runs. So everybody who has understood the drill gets it |
| Two | Halfway between the good runs of the learner, one in four, and three stars. They need practice, and luck hardly ever earns them |
| Three | The exact driver, in three of four runs. So nobody is asked for more than that |

- Every robot speed has its own stars, and a faster robot has to be driven better. Only Precision has two exceptions: Class Bot Plus has an easier first star at Normal than at Calm, and Roller Tube has easier stars at Full than at Normal, each by 1 mm. That is what the physics gives, and a test lists them.
- Whoever changes the speed in the middle of a run gets each star at the speed where it is hardest. So a change on the way never makes a star easier.
- With a whole tree Tree Lifter has three ways over the bumper: slowly until the whole robot is over, as the display says; slowly only while the first wheels go over; or fast all the time. At Normal and Full the automatic driver tries all three, in every drill. The stars come from the best way on which no run failed. In the ramp run that is the second way: three stars need 4.6 s at Normal and 4.0 s at Full. A learner who never holds `Shift` takes 4.9 s and 4.4 s at best. That is worth two stars, but it lost the cone in 9 of 96 runs. Whoever holds it all the way still gets the first star, and then the result says when to speed up again. [How often the tree falls](../robots/robots.md#over-the-bumper-with-a-load).
- In the ramp run the first star gives 1.6 times that time, because the learner knows the way and a beginner stops to think.
- In the nursery rush every win is worth the first star: being first is what the drill asks for. The rival of these measurements is a Rookie with the same robot.
- In the last 30 seconds the automatic driver plays every choice of every situation. One star is for any points won, two for as much as the second best choice, three for as much as the best. Nobody gets a star for doing nothing.
- Precision with Roller Tube is [the exception](../status.md#known-gaps): there the learner lands as well as the exact driver too often.

### What the field shows in a drill

Everything lies there as a coach would lay it on a real mat: tape, a printed word, a small rule. The official tapes are blue, red and green, so ours are white and black, and nobody takes them for a part of the game.

![Precision: the claw holds a whole tree over a container beside a finished one. Small green rules show the room on each side, 30 mm at the smallest](../media/precision.jpg)

- **Lines.** What counts is the thin black line in the middle of the tape. It lies exactly where the judge measures. The word stands beside it, on the side of the bumper, so whoever stops at the word has not gone too far.
- **Rules.** They begin at the piece and end at the wall, exactly between the two points that were measured.
- **Numbers.** The smallest room always has one, the others only where it fits. They are rounded down, so the picture never promises more room than there is.
- **The ghost.** It stands where the best run was at the same time after the start line. It holds no pieces, because the run is recorded without them. It has a hole around the own robot, and fades when it comes close to the camera.

![Ramp run: the robot is over the finish line, the best run is still at the bumper as a robot of glass, and the board says 0.8 s ahead](../media/ramp-run.jpg)

### The strategy lab

A bot plays whole matches with the chosen robot and three plans. The page shows how the points grow with each plan, which one earned the most and why.

| Plan | What the bot does |
|---|---|
| Tree by tree | It finishes the tree that it has begun. Only then it begins the next one |
| Blocks first | It stacks all blocks, as long as time is left for all cones. Then come the cones |
| Nearest piece first | It takes the piece that is closest, and sets it down where it is worth something |

- **The plan is the only difference.** The bot is always the champion at the chosen speed, and every plan plays on the same fields. A plan only chooses between the moves that the bot sees anyway (`src/control/bot/building-plan.ts`).
- **A robot that cannot do a plan does what is closest to it.** Tree Lifter cannot set a cone on two blocks: its cone comes with the second block. So "Blocks first" means for it: first one block on every place.
- **One match is luck.** The line is the match in the middle, and the shade goes from the worst to the best one. A plan is called better only when it was ahead on so many fields that a coin would do that in less than 1 of 20 tries. That needs at least six matches with each plan. Before that the page says that it can still be luck. "More matches" plays on where the last ones ended.
- **One match in the middle.** Of each plan it is the match in the middle by the final score. With an even number it is the lower one of the two, never something halfway, and at the same score the one on the first field. The line, the row of the table at every second and "Watch" all show this one match. So its numbers add up, and what is different at another second has changed in this match. While the bot plays, another match can take its place, but only when a match is over. Which plan is better is decided by all matches, and so is whether one was ahead earlier in the match.
- **Any second.** A slider goes through the match, and under it stands what each plan has there. A piece in the hand costs nothing yet; the last point is the final count.
- **The reason comes from these matches,** never from a fixed text: the trees and how fast they were built, the stacks without a cone, or the penalties and their rule.
- **Real physics.** The matches run in workers beside the page, up to nine at once, and two processor cores stay free. A field that would not be over within 100 seconds is not begun, so a slow computer plays fewer matches. Leaving the page or starting a match stops them at once.
- **The match in the middle can be watched** in the replay, from any second. The recordings of all matches would need too much memory, so the workers keep only those on the first field of a comparison. When another one is in the middle, a worker plays that one again: the same plan on the same field always gives the same match. Until it is done the button says "Watch soon". These workers stay, with a physics engine of their own. When somebody leaves the page or starts a match, these workers go and give their memory back. The numbers stay.

`npm run measure:lab` plays the same matches without a page.

### Be the referee

Two bots play a match and break rules on purpose. The student stops the match, names the team and the rule, and sees at once whether that was right.

- **Watching.** The whole field is in the picture, and the desk of the referee lies beside it. `Space` stops the match, `→` makes it four times as fast until it is pressed again, also after a call, and `C` follows one robot from near by, so one can count what it holds.
- **Calling.** `←` is Blue, `→` is Red, and `1` to `5` are the rules, in any order. Time stands still, because knowing the rule matters, not typing fast. The desk says that the mouse turns and zooms the picture: from the usual place nobody can count the pieces in a hand.
- **After a wrong call** the answer gives nothing away: only that it was the other robot, or another rule, or nothing at all. So the student can look again.
- **A rescue in the own Starting Plot** looks like every other one, but it is free. Whoever calls it is wrong and reads why.
- **After a right call** the scene from the replay shows the moment. A link opens the rule.
- **What was missed** goes into the list on the desk three seconds after it was over. A click shows its scene, and so does `R` for the last one.
- **The end.** Loose pieces, pieces that a robot still holds, walls and trees that touch count only when time is up. So the student judges the last picture, one side after the other, and may look into the containers. That camera looks down at 83 degrees. The walls lean outwards by 11, so none of them hides a gap.

| The student calls | It counts as |
|---|---|
| The right rule and team, from half a second before to three seconds after it could be seen | right |
| The wrong team, the wrong rule, or something that did not happen | wrong |
| The right one, but later | missed, not wrong as well |
| The same one again | wrong, because it was called already |
| One of two robots that drove into each other | right, and nothing is missed. The answer says that both teams pay, and whoever calls the other one, too, is right twice |
| Something that the official rules leave open | nothing, and the desk says "Rule not clear" |
| Something that another referee could see differently | nothing, and the desk says "Hard to say" |

**"Rule not clear"** is for the questions in `src/spec/readings.ts`: a piece in the hand at the end, a push without a crash, and a wheel on the other half of the bumper. **"Hard to say"** is for what lies close to a limit, whether our referee counted it or not: a robot on the second tape of the border, a touch in which both robots are slow, anything but a hit that can be seen for less than a second, a gap of less than 4 mm between two trees. `src/modes/judging/truth.ts` and `final.ts` have the list.

**The mark** is the share of right calls in all that were right, wrong or missed. The page keeps the best one of each match, under a fingerprint of what there was to call. When a new measurement changes a match, its old mark no longer counts. The next match is always the first without a mark, and later the one that went worst.

**Where the mistakes come from.** `BotOptions.careless` names the rules that a bot breaks. Each mistake is a short job for the same hands that build the trees, such as a run into the other robot or a fourth piece below a full load. Both bots drive with the same orders as a player, so our referee knows every answer.

**Ten matches** stand in `src/modes/judging/matches.ts`. `npm run measure:judged -- --seeds 1-8` tries eight seeds for each of them. It takes the one with much to call by both robots, short breaks and few things that are hard to say. In these ten, each match has 13 to 21 clear mistakes, and at most 31 seconds without one. When the bots or the physics have changed, the same command chooses again. A test plays the beginning of two matches and turns red when somebody forgot it.

**On a slow computer** the match is computed ahead, while the student still reads the menu. The less is ready, the slower `→` makes it. If the picture catches up all the same, it waits.

### The rules

One page, for one minute. It opens from Think, from the pause and from every penalty card, and the match waits.

- **Points.** The finished tree with its numbers, and every penalty with one drawing of the mistake and one sentence. The drawings are true to scale. What costs the points is red and has a ring round it, so nobody needs the colours.
- **Not clear yet.** Eight questions that the official rules leave open, each with "We count:" and a few words. We chose those that change how somebody plays, or which robot a team builds. [All our readings](../competition/rule-interpretations.md) are one click away.

A penalty that rests on such a decision of ours says so on its card: "Rule not clear". Every other card says "The rule". `src/spec/readings.ts` holds the questions, and a test compares each one with its row in the document.

## Tournament

Five matches against five other teams, as on the day of the finals. The matches are full matches like any other. The tournament only decides who comes next, which pieces lie in the nurseries, and what is written in the table.

**The other teams** are named after trees. Each has a robot, a level and a way to play that fits both. Two are Rookies, two are Regulars, one is a Champion. They get stronger from match to match, by the points that each was measured to reach with its robot. So a Champion with a slow robot can come before a Regular with a fast one.

**Their results are real.** While you play, the other four teams play each other, two against two. Their points come from [a file with matches that our bots really played](../../src/modes/tournament/match-book.json): 216 of them, six for every two teams, three on each side of the field. Every line has the two teams, the seed and the points, so anybody can play the same match again. `npm run measure:tournament` writes the file.

**The table** shows the sum, the average and the best match of each team. The sum gives the place. The page says that nobody has published how the real competition adds up its games ([reading 14](../competition/rule-interpretations.md)).

**One robot.** A real team brings one robot, so the robot and the crew of the first match stay to the end. Whoever chooses another robot later is asked: go on with the first one, or begin a new tournament.

**Stopping is allowed.** The browser keeps the tournament after every match. A match that was left does not count and begins again with other pieces, and the page says how often that happened. When two tabs play the same match, only the first result counts.

**Between two matches** the page shows the table, the other two matches of this round, the robot of the next opponent, and one piece of advice. It is about the rule that has cost most points so far. When all its penalties together cost less than a tree, it is one more tree: a team that lost by 440 points learns nothing from 20 points at the wall. After the last match the page shows how far the five results lie apart, what the average would be without the worst one, and a button to the mode that trains what the advice says.

## Sound

The page makes every sound itself, with numbers. There are no sound files, so there is nothing to download and no licence to ask for. And a motor can do what no recording can: follow its real speed.

**You hear what you see.** The sound is worked out from the same positions as the picture. So your robot, the bot, a friend and a replay all sound by the same rules, and nothing can be heard that did not happen.

**Why a motor sings.** In every gearbox teeth meet teeth, and each meeting is a small knock. A wheel at full speed turns about 5.3 times a second. The stage of gears before it turns 3.6 times as fast, and 55 teeth meet in each turn. That makes 1,050 knocks a second, and the ear hears a tone. Drive slowly and it goes down. A motor that works hard is louder and brighter.

| You hear | How it is made | What it tells you |
|---|---|---|
| Drive motors | Two gear stages and the chain, louder with the current | How fast you are, and when a wheel spins without grip |
| Arm or lift | Its own gears. The Core Hex motor of the arm is rougher than the HD Hex motor of the lifts | It moves, and it has arrived when it stops |
| Servo | A short high "zip" | The claw or the wrist moves |
| Servo that holds | A quiet low hum, 50 small pushes a second | The claw still presses on a piece. At Roller Tube it is the other way round: a rubber band closes its arms, so its servos work while they are open |
| Grip | A soft rub of foam, or a dry clack | A piece is in the claw, or nothing |
| Wheels | A soft rush on the mat, a rougher one on the bumper, a scrape when they slip | Where your wheels are |
| Knocks | Wheels on the bumper, foam on the mat, on foam or in a container, the wall, another robot | How hard it was |

**Signals** are short notes of wooden bars, from one scale. The higher a block or cone stands, the higher its note, and a finished tree plays all of them. Lost points go down, and out of the scale. A penalty is a whistle. In the last ten seconds every second ticks. Of the opponent you hear only penalties, finished trees and a new leader.

**How loud.** Off, low, medium and high, in the settings and in the pause menu. What comes often is quiet: a tick has 12 dB less than the start signal, and nothing is louder than that one.

**When it is silent.** Before the first click or key, because browsers want it so. In a pause, and when the window is not in front. If the computer cannot play sounds, the game goes on without them. Signals stay away in a replay, and in a match that you judge: a sound for a penalty would tell you the answer.

**Two players.** The robot of the left player sits a little to the left, the other one a little to the right, as in the picture. Each has 3 dB less, so two robots together are as loud as the one of a player alone.

**The hall** answers softly when two robots play against each other: people murmur, and they get louder after a finished tree and at the end. In practice, in a drill and in the solo match nobody talks, so that you hear your own robot. `hasSpectators` in `src/modes` decides it.

**What is known and what is guessed.** The gear ratios are [from REV](../robots/rev-kit.md). That the planetary gears run in a ring with 55 teeth follows from these ratios, but REV does not say it. The teeth inside the Core Hex motor and inside the servo are guesses. So is the hum: a control hub tells a servo 50 times a second where to stand, and we took that as its tone. How loud the parts are against each other is a guess, too.

## For everybody

**Larger text.** All sizes of the pages come from one font size. It grows with the window, with the font size of the browser and with the setting "Text size": large is 1.4 times and very large 2 times the normal size, as far as the window has room. Every page keeps at least the room that it has in a window of 640 x 360 with normal text, and each page is tested there. So very large text is twice as large at 1920 x 1080, and 1.7 times at 1366 x 641. That is why the style sheets ask for room in the size of the text, with container queries in `rem`. A media query would not notice the setting.

Where the room is short, a page may say something in fewer words, but it should not leave it out. Beside large scores there is no room for the small pictures of the trees, so below them stands "2 trees".

**Without colours.** Blue and red also have a place, a side or a word. High contrast in Windows takes the colours of a page away. `src/ui/styles/forced-colors.css` then gives everything that is chosen a colour of the system, and the two teams keep theirs.

**Without a mouse.** `Tab` leads through every page. In a match all keys belong to the robot, so there it does nothing.

**With a screen reader.** The display speaks your points, a new leader, the last 30 seconds and every penalty. A reader says only the last text that stands there, so the next move waits three seconds after such news (`src/ui/logic/speech.ts`). It cannot say where the pieces lie, so nobody can play by ear alone.

`tests/e2e/access.spec.ts` tries this in a browser.

## The hall

A match against another robot should feel like the day of the match. So the hall is full: barriers, a referee at a table and one at the corner, a scoreboard, tables where other teams work on their robots, and people who watch. When you are alone on the field, the same room is empty and quiet. A learner needs nobody who looks on. A match that you judge has no full hall either: the scoreboard would tell you the answers.

- **The pieces come first.** The field has the strongest colours in every picture. Clothes, banners and tables are calm, and behind the containers the floor stays free.
- **Nobody is in the way.** Whoever comes between your camera and the field fades away.
- **People are models,** like the small figures in a model of a house: true sizes, simple shapes, no faces. They look round, and some lift their arms for a finished tree. In a pause, in a replay that stands still, and when the computer is set to less motion, they stand still. From the place of a driver you look down at the field and see only the legs of those who stand. So children sit on the floor in front of them.
- **The scoreboard** shows the time and both scores, in a replay those of that moment. It stands at the back barrier, at the height of the eyes, because a camera that follows a robot hardly ever sees a board that hangs high.
- **No names.** There is no school, no company and no logo in the hall, and no real person.

**How it is made.** Everything comes from code, so nothing is downloaded. The light is worked out once, when the hall is built, and is then part of the colours. The menu builds the hall last, in small steps after each picture, so it answers as fast as without it.

**What it may cost.** At most 1.5 ms for each picture. The hall has six parts, from the most important to the least, and each [says what it costs](physics-notes.md#the-speed-of-the-picture). The quality of the picture decides which ones there is time for. When pictures come late, the automatic quality empties the hall first, and only then makes the picture coarser.

## Phases

Every phase ends in something complete: the tests pass, the documents match the code, the site is updated, and a release is published. So work can stop after any of them.

| Phase | Release | What a student can do afterwards |
|---|---|---|
| 1. The field | v0.1 | Drive the Class Bot Plus on the field in its official sizes, build trees, play a 3-minute solo match with full scoring and a penalty log |
| 2. Choose your robot | v0.2 | Swipe through three robots, drive each, compare measured results |
| 3. The opponent | v0.3 | Play a full match against a bot on three levels, with animated scores and a results screen |
| 4. Training ground | v0.4 | Precision placement, ramp run, nursery rush, learning path |
| 5. VAR | v0.5 | Replays with reasons, highlights, rewind and fix |
| 6. Two players | v0.6 | Versus and driver-and-operator on one keyboard |
| 7. Think like a team | v0.7 | Strategy lab, last 30 seconds, be the referee |
| 8. Tournament day | v0.8 | Five-match tournament, sound, final look of the arena |
| 9. Version 1.0 | v1.0 | The same game, lighter and faster: refactoring, performance, video and finished documentation |

After 1.0, in any order: tablets and phones, gamepad, code mode with FTC-style commands, accounts and the team's own robot.
