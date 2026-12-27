# Contributing

Ideas, corrections and pull requests are welcome, above all from teams preparing for the same game. Please keep names, photos and other personal data of students out of issues, code and pictures. [How we treat each other](CODE_OF_CONDUCT.md) is one short page.

## Report something

[Open an issue](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/new/choose). There is a form for each case:

- **A rule or a size is wrong.** The most useful report there is. Add a link to the official source, or say how you measured.
- **Something does not work.** Say how to make it happen again.
- **An idea for a mode or a robot.** Say what a student learns from it.
- **A question** that [the documents](../docs/README.md) do not answer.

Issues with the label [good first issue](https://github.com/AvazAsgarov/habitat-rebuilder-sim/labels/good%20first%20issue) are small and need little knowledge of the code. If there is none at the moment, open an issue with your own idea and ask where to begin.

## Send a change

1. Read [AGENTS.md](../AGENTS.md): it has the commands, the map of the code and the rules.
2. Say in the issue that you are working on it, so that nobody does it twice.
3. Make a copy of the project that belongs to you: press **Fork** on GitHub, and take away the tick at "Copy the `main` branch only". Then clone your copy. Only the maintainers work without one.
4. Start a branch from the branch of the next release. It is called like the lowest number among the open [milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones), for example `v0.8`. If there is no such branch, start from `main`.
5. Write a test first where the change can be tested without a browser.
6. Commit in small steps. Each one makes sense alone and passes the type check. The first line says what it does, like "Slow the arm down near the floor".
7. Run `npm run format`, `npm test` and `npm run build`. All tests together take about a quarter of an hour on a computer with four cores. So while you work, run only those beside your change: `npx vitest run src/rules`.
8. Open a pull request into the branch you started from. The template asks what a player will notice and how you checked it.

GitHub then checks the format, the types, the rules and the physics, and plays the game in a real browser. Before your very first pull request is checked, a maintainer has to allow it.

**A change is finished when** all checks pass, somebody has seen it work in a browser if a player can notice it, new behaviour has a test, and the documents that describe it and [the changelog](../docs/changelog.md) changed in the same pull request. Before the merge, somebody who did not write it tries to break it. What they find is fixed or written down as a [known gap](../docs/status.md#known-gaps).

## From an issue to a release

Every release is a [milestone](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) with its issues, and has one branch where its parts come together.

```mermaid
flowchart LR
  issue[Issue in a milestone] --> work[Branch v0.3-bot]
  work -->|pull request| release[Branch v0.3]
  release -->|one pull request| main
  main --> site[Site publishes itself]
  main --> notes[Release v0.3.0]
```

| Branch | What is on it |
|---|---|
| `main` | The newest release. Every change here goes straight to the public site, so the branch is protected: nothing gets in before all checks have passed |
| `v0.3` | The next release. It grows only by pull requests |
| `v0.3-bot` | One piece of work: the release, a dash, the topic |

- An issue gets a milestone, a kind (`bug`, `accuracy`, `enhancement`, `documentation`) and an `area:` label. The pull request gets the same labels: they sort the release notes. A change that no player notices gets only `area: project`, and then it stands under "Behind the scenes".
- Pull requests are merged with a merge commit, so the small steps stay in the history.
- GitHub closes an issue by itself only when the change reaches `main`. So the pull request of the release lists all of them: "Closes #12, closes #13".
- Once a month Dependabot suggests new versions of our tools, in pull requests into `main`. Do not merge them there: they would reach the players untested. Merge the branch into the next release instead and play a match.

**Publishing a release**

1. All issues of the milestone are done or moved to a later one.
2. If a robot, the bot, the physics or a rule changed since the last release, measure again in this order: robots and drills, the bot, the matches to judge, the tournament. [AGENTS.md](../AGENTS.md#commands) has the commands, and GitHub can play the matches. Trial matches of the tournament do not get into `main`: the check of the pull request turns red. Read the new numbers. Do they make sense? If a sentence under [What came out](../docs/robots/robots.md#what-came-out) is no longer true, a test fails. Then change the sentence there and in the test.
3. If a robot, the physics or the course of a drill changed, raise `EDITION` in `src/replay/edition.ts` by one, once for the whole release: nobody can beat a best run that was driven with another physics. A rule belongs to it when it changes what a drill counts: the points in Last 30 seconds, or the moment of a penalty, because that ends a run in the other drills. If nothing of that changed, leave the number alone, or every player loses the best runs.
4. Play a whole match in a browser, with every robot. Start the workflow [Play in all browsers](workflows/browsers.yml) by hand for this branch, and look at the pictures in its reports: no test sees a wrong colour. If the robots, the light or the screens look different now, [make the films again](../docs/design/films.md#before-a-release).
5. Set the version in `package.json` with `npm version 0.3.0 --no-git-tag-version`. The page Settings shows it.
6. Bring [the changelog](../docs/changelog.md) with its date, [the status page](../docs/status.md) and [README.md](../README.md) up to date.
7. Open the pull request from `v0.3` into `main` and merge it when the checks pass.
8. Open the public link and play a moment. Is it the new version?
9. Publish the release `v0.3.0` from `main`, together with the films. GitHub collects the notes; write the first lines yourself, for players. First make sure that every pull request has its label: `gh pr list --state merged --search "no:label"` finds the others.

   ```bash
   gh release create v0.3.0 --target main --title "v0.3.0 The opponent" --notes-file notes.md --generate-notes dist-films/site/*.mp4
   ```

   The site then publishes itself once more and takes the films along. Without new films leave the last part out: the page keeps those of the release before.
10. Close the milestone and delete the branches.
