<!--
Title: Conventional Commits, `type(scope): imperative subject` (docs/standards/commits-and-prs.md).
Settle every question and open point before opening the PR: the body states what was decided and asks nothing.
-->

## Description

<!-- A few sentences: the context, why this change, and what it changes for the player and/or the developer. -->

Closes #

<!--
Map changes only: fill in the line below from this branch's map; for any other change, delete it.
- Build peak: `/usr/bin/time -l pnpm map`, its maximum resident set size.
- Start heap: `pnpm perf <url> --desktop` on a production build (`pnpm build`, then `pnpm preview`), three runs (docs/standards/playtest.md).
- Largest tile: the `largestTile` bytes that `pnpm map` prints; `pnpm test:map` fails past 0.7 MB.
- Phone: `pnpm perf <url>` on the same build, three runs, each number beside main's (docs/architecture.md, "Start-up budgets").
Under 10% headroom on any figure, or a phone number within 10% of a budget main holds, the next part waits for an engine issue (docs/standards/map.md, "New map part or biome").
-->

Headroom after this change (map changes): build peak __ of 3 GB, start heap __ of 150 MB, largest tile __ of 0.7 MB; phone first frame __ of 6 s, __ of 5.0 MB before it, longest task __ of 200 ms, p95 frame __ of 17.5 ms (main: __, __, __, __).

## Proposed changes

<!-- Every change. For a long list, only the most important and impactful ones. -->

-

## How to test

<!--
Manual steps only, numbered; CI runs the automated checks, so do not list them.
- Gameplay (anything the player sees, hears or does): how to playtest it. The URL or seed (`?seed=N`), where to go (a place name, or `gta.teleport(x, y, angle)` in the console), what to do there, and what to see or hear.
- Tools or DX only: the commands to run, and the output, files or behaviour that show it works.
-->

1.

## Preview

<!--
Screenshots, before/after shots of the same spot, playtest videos. Attach them with `gh pr create --attach 'shot.png#alt text'`.
They carry no local paths, personal names or e-mail addresses. Nothing to show: write "No visible change".
-->

| Before | After |
|---|---|
| | |
