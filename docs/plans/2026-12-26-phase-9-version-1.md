# Phase 9, "Version 1.0": implementation plan

Finished with v1.0 on 2026-12-27. History: the documents under [docs/design](../design) say how it is today.

**Goal:** the same game, simpler inside, faster, tried on other computers, and explained so well that a stranger can go on with it.

**Architecture:** nothing new for the player except what was missing. Every change has to make something smaller, faster, clearer or safer, and says what.

**Read first:** [design](../design/simulator-design.md), [status](../status.md), all [plans](.).

## Decisions

| Question | Decision | Why |
|---|---|---|
| What comes first? | A list of everything that is weak: known gaps, open issues, and a review of every folder by a separate AI session that did not write it | Tidying without a list only moves things |
| What is a known gap allowed to be in 1.0? | Something that needs a real robot or real pieces to decide, or a limit that the page tells the player | Everything else is a bug |
| How large may a file be? | No fixed number. A file has one job, and its first line says it | Numbers make people split in the wrong place |
| Which browsers? | Chrome, Edge, Firefox and Safari's engine play a whole match on GitHub's machines before every release | Students have what they have |
| Which computers? | 60 pictures a second on the notebook we measure on, a playable match at a quarter of its speed | School laptops are old |
| How big may the first load be? | At most 300 kB before the menu can be used, and 3 MB for the whole game without its films | A school network is shared |
| How long must it run? | Twenty matches and replays in a row without growing | A practice evening |
| Who can use it? | Everything with the keyboard alone, no meaning by colour alone, readable at 200 % | Every team has different people |
| What does the film show? | A new trailer of about a minute, and a tutorial with the present screens | The old ones show version 0.3 |

## Tasks

1. **Reviews** of every folder, and one of the whole game by somebody who sees it for the first time.
2. **Simpler code:** what two places do, one does. What nobody uses goes.
3. **Speed and size:** measured before and after, on every quality level.
4. **Other browsers and slow computers.**
5. **Reading and hearing:** keyboard, contrast, screen reader, larger text.
6. **Documents:** one place for each fact, and a path for a new contributor from the clone to the first change.
7. **Films, pictures, README.**
8. **Release v1.0.0.**

## Tests

- [x] All earlier tests, unchanged where the behaviour is unchanged.
- [x] A match in each browser engine, on GitHub.
- [x] A test that fails when the first load gets larger than its limit.
- [x] Twenty matches in a row: memory and pictures a second at the end are those of the beginning. [The numbers](../design/physics-notes.md#a-whole-evening). For the pictures a second the matches in between were short.
- [x] Somebody follows README and AGENTS.md on an empty computer and changes something. It was an AI session in a fresh folder, on a computer that had Node already. No person has tried it on an empty one.

## After 1.0

In any order: tablets and phones, gamepad, code mode with commands as on the real robot, the team's own robot, accounts.
