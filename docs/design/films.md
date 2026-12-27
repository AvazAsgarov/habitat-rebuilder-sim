# Films

The trailer, the tutorial and the small loops in the README are made by code. When a robot gets a better look, one command films everything again:

```bash
npm run films
```

It makes one film after the other: first the loops, then the picture for shared links, the trailer and the tutorial. When something stops it, give the same command again: it goes on where it was, and what is done stays done. `npm run films -- duel trailer` makes only these, in this order. You need Google Chrome, a graphics card and [ffmpeg](https://ffmpeg.org). The titles are set with [HyperFrames](https://github.com/heygen-com/hyperframes), which `npx` downloads the first time.

## Before a release

Films are large, so they go into the repository only once for each version, after the last change to robots, light and screens:

1. Push a branch named `films/anything`. [GitHub](../../.github/workflows/plan-films.yml) looks for the matches that the films tell about. Put both files of its artifact `film-plan` into the folder `dist-films`. Without them your own computer looks for the matches, and that can take an hour.
2. Run `npm run films`. Use the computer for nothing else meanwhile. Two browsers film side by side. `LANES=3` in front of the command makes it three, but on a notebook with 16 GB a third one filled the memory and made the work only an eighth faster.
3. Watch every film from beginning to end, with sound. A robot that drives differently can leave the picture.
4. Do what the tutorial says, in the simulator, at the same time. Is every line there when you need it?
5. Commit `docs/media` and `public/share.jpg`. What the README loads stays under 20 MB, and any other page under 10 MB. A test adds it up.
6. Publish the release with the whole films from `dist-films/site`. [The command](../../.github/CONTRIBUTING.md#from-an-issue-to-a-release) is in the list for a release.

The physics can change after a film was made. Then the same match ends differently in the simulator. The film is not wrong because of it: it shows the game, not a promise how a match ends.

## How a film gets onto the site

The whole films are too large for the repository, so they hang on a release. Whenever the site is published, [bring.ts](../../tools/films/bring.ts) copies them from there into the folder `films` of the page, each one from the newest release that has it. Since a release comes after the page, [a small workflow](../../.github/workflows/films.yml) publishes the page again after every release.

- Without a film the page is published as it is, and its link in the README leads to "not found" until the release is out.
- When a film does not arrive whole, the page is published without it and the run shows a warning.
- The package for classrooms without internet is built from the code alone, so it has no films and does not grow.

## What is real

Every film is played and not drawn: the same physics, the same referee, the same pictures and the same sounds as in the simulator. The robots are driven by bots, by the automatic driver, or by keys that somebody wrote down. Only the camera belongs to the film. Slow motion and time lapse are used, and the clock on the scoreboard always tells the true time of the match.

**The trailer** tells one story. The blue robot loses a match, because it runs into the other one once. The player looks at the replay, trains, judges a match, compares plans, tries the other robots, plays with a friend, and wins the last match of a tournament.

- The two matches are whole matches. The plan plays one after the other until it finds two that go like this: in the first one the collision is the only penalty, and blue loses by no more than these 100 points. In the second one the last tree of blue turns the match a few seconds before the end.
- A bot sits in the seat of the player. In the first match it does not look out for the other robot after its first tree, until that has cost points. In the second one it takes a rest after each tree, as people do.
- The results in the table of the tournament come from matches that our bots really played, also the four of the player.
- The curves of the strategy lab come from matches that were played for the film.

**The tutorial** first shows the finished tree, because nobody can build what they do not know. Then it shows the whole way there, from the yellow button of a first visit to the 140 points. That way is the first three steps of the learning path: a block over the bumper, a block in a container, a tree. The match has no cut and no slow motion, and it runs at the calm speed that a beginner gets. The automatic driver waits a moment before each key, so that people can follow. The picture is the screen of somebody who plays for the first time: the same camera, and the same line that says what to do now. The yellow strips, the keys below and the yellow circle around the aim ring belong to the film. The strips say only what that line leaves out: which keys to press now, and where the ring belongs.

**The replay** in the README shows an arranged match. None of the matches that we looked through had four loose pieces on one side. So a [small driver](../../tools/films/stage/collector.ts) of the film sets one block after the other onto the mat. The decision, the replay and its camera are those of the simulator.

## How a picture is made

A film does not record the screen. The [stage](../../tools/films/stage/stage.ts) stops time, moves the match on by a sixtieth of a second and takes a picture, as slowly as the computer needs. So a film has exactly 60 even pictures a second on any computer.

Each picture is the sum of 4 to 32 exposures at slightly different moments and places on the lens. That gives soft edges, a blur on everything that moves fast, and a background that is out of focus, like in a real camera.

## How the sound is made

No microphone and no loudspeaker is needed. While the stage films, it writes down what the simulator would tell its sound. Then [the same code](../../src/sound) that sounds in the simulator plays that onto a [tape](../../tools/films/stage/tape.ts), so sound and picture always fit. Slow motion sounds lower, as in a replay. During time lapse and on the pages of the menu only the people in the hall can be heard. [mix.mjs](../../tools/films/mix.mjs) lays the sounds of all takes under the film. Then it measures how loud the whole film is, and makes it as loud as other films on the web. There is no music, and nobody speaks. The loops in the README have no sound.

## The steps

| Step | What it does | Where the result goes |
|---|---|---|
| `node tools/films/plan.mjs` | Plays all matches ahead without a picture, and notes when each take begins | `dist-films/plan.json` |
| `node tools/films/shoot.mjs` | Films the takes and records their sound. They are listed in [takes](../../tools/films/stage/takes) | `dist-films/takes` |
| `node tools/films/cut.mjs` | Cuts takes together, lays titles on them and the sound under them. Each film is a list of shots or a page in [edit](../../tools/films/edit) | `dist-films` |
| `node tools/films/share.mjs` | Makes small loops and still pictures for our pages, and whole films for the site | `docs/media`, `dist-films/site` |

`npm run films` does them in this order. The last three also take names, for example `node tools/films/shoot.mjs bumper`. For a quick look, `SIZE=960x540 EVERY=12 EXPOSURES=4` films only every twelfth picture, small and rough. It needs no plan and takes the matches as they stand in [games.ts](../../tools/films/stage/games.ts). Every size shows the same page, laid out for 1920x1080, so what you see small is what the film becomes. `LOOK=1.5,8,20 node tools/films/cut.mjs trailer` then shows the words at these seconds, without cutting the whole film.

No word and no key may lie outside the picture. [A check](../../tools/films/inside.ts) looks ten times a second, in every take that shows the display or the keys, and in every cut before it is made. When something is cut off for a third of a second, the whole command stops and says where: `first-tree at 0.3 s, "W" on the left`.

## A new take

A take says which match, from when, how long, and where the camera is. Write the start as something that happens, not as a time: `{ rule: 'S-TREE', plus: -0.5 }` begins half a second before the first tree of the blue robot. The film then still fits when a robot drives differently one day.

- **The match.** With `seek` in [games.ts](../../tools/films/stage/games.ts) the plan plays one seed after the other until it finds the match that the film wants to tell. Write a seed that it found into the file, and the next plan begins there.
- **The end.** The clock of a match stops at its end. A take may begin there, but not a moment later, or the stage stops with a message.
- **The order.** Takes of the same match that follow each other are filmed in one go, so keep them in the order of the match, half a second apart. Otherwise the stage plays the match again from the start for each of them.
- **The camera.** Near the floor it needs a free view, and in every match the pieces lie somewhere else. Put it into `clear(...)`: when something hides the hand, it walks around the hand until it sees it.
- **Two friends.** Write `isFriend: true` beside the other robot in the game. The picture then has two halves, and the camera is asked once for each of them.
- **A drill.** `mode` in the game chooses it. `best` says who drove the best run before, and that one drives along as a robot of glass.
- **A replay.** `replay` names the rule that people should see. The match is played past the decision, and then the replay opens as in the simulator, with its own camera.
- **A match to judge.** `judged` says which one, and `judge` what the referee presses and when.
- **A page of the menu.** `page` in the game names it, see [pages.ts](../../tools/films/stage/pages.ts).

## A new version of the simulator

The trailer needs a new shot then, not a new film:

1. Add a take to [the takes of the trailer](../../tools/films/stage/takes/trailer.ts).
2. Add one entry to [its shots](../../tools/films/edit/trailer/shots.ts): the take, its seconds, and at most one short line. `place` lays the line where nothing happens. Everything after it moves by itself.
3. Ask what it does in the story. A shot that only shows one more thing makes the film longer and not better, so take an older one out. A test checks that the film stays about a minute long, and that every line stays long enough to read it.
4. Run `npm run films -- trailer`.

The words of the tutorial need no times. The stage writes down when each key is pressed, and [the cut](../../tools/films/edit/first-tree/index.html) says beside which of them a line appears. When the first steps of the path or the first page change, open the simulator in a private window and do what the film says, from the first click to the last.

## The picture of a shared link

When somebody sends the address of the simulator in a chat, the chat shows [share.jpg](../../public/share.jpg). The page for phones shows the same picture before the film starts. It comes from the end of the take `share`, cut to 1200x630. The head of [index.html](../../index.html) says its size, and a test checks that. `npm run films -- share` takes a new one.

## The picture before the field

The field needs a moment until it is built. Until then the page shows a still picture of it, `src/ui/styles/field-blue.webp`, or `field-red.webp` for those who play on the red side. It has no robot, because the page cannot know yet which one you have chosen. The camera, the light and the pieces are those of the menu, so the field comes without a jump. Draw both pictures anew when the hall, the light or the camera of the menu changes:

```bash
node tools/films/still.mjs
```

Each has about 9 kB, and [a test](../../tests/first-load.test.ts) keeps them small.

## Why loops in the README

GitHub removes `autoplay` from a video, so a film there waits as a gray box for a click. An animated WebP starts by itself, with all 60 pictures a second. It gets large, so a loop is short, and people with a slow line should not wait long: the whole README stays under 20 MB. A camera that moves costs the most, because every picture is then new. Write `whole: true` for such a loop, or slow shadows on a wall turn into spots. When a loop does not fit into its limit in [films.ts](../../tools/films/films.ts), the work stops and says so. People who asked their computer for less motion see a still picture.

So a loop has to show something that a still picture cannot. These six do:

| Loop | What only a moving picture shows |
|---|---|
| `trailer` | One whole trip: three pieces, the bumper, a tree |
| `duel` | Both robots build at the same time, and every tree counts |
| `friends` | Two halves, one clock, and the lead changes |
| `replay` | The match stops where the referee decided, and everything else goes dark |
| `ramp-run` | The robot of glass falls back |
| `build` | One robot needs three trips where the others need one |

A penalty card, the full hall, the page Path, the rules of the drill Precision and the end of the tutorial say the same in a still picture. They are filmed too, so no picture stays old when the simulator changes. Two more loops stand on the pages that explain them: the gears on [the robots](../robots/robots.md#arm-and-lift), and the cameras in [the design](simulator-design.md#driving).
