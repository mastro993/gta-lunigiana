---
name: map-change
description: "Map change: a change to a map input, which can move what a built map holds. Use when a change touches the map build in src/tools or the sim and render code it imports, a part's manifest in data/parts, data/raw.lock.json and the fetched inputs, or package.json and pnpm-lock.yaml. Code the build never imports, such as the HUD or the audio, is outside it."
---

# Map change

A map change is a change to a map input ([GLOSSARY.md](../../../GLOSSARY.md)). Each step meets the rules in [Every map change](../../../docs/standards/map.md#every-map-change). Each tool's flags and output are in [Checks and tools](../../../docs/map.md#checks-and-tools), and those of `pnpm map-diff` and `pnpm stream-setup` in [Adding a part](../../../docs/map-parts.md#adding-a-part).

## Steps

<!-- The map-part skill cites these numbers (steps 2, 3, 4 to 8, 6, 8 and 9): renumber them together. -->

1. **Scope.** List the map inputs:

   ```sh
   node --input-type=module -e 'const { mapInputs } = await import("./src/tools/map-key.ts"); console.log(mapInputs().join("\n"))'
   ```

   Done when a file the change touches is in the list, or the change adds a part's manifest or a file the build will import. Otherwise the change is no map change, and this skill ends here.

2. **Keep the before.** Before your first edit to a map input, check each built map's map stamp. A before must be clean and built from a commit whose map inputs equal HEAD's, the test `pnpm stream-setup` applies:

   ```sh
   node --input-type=module -e '
     const { inputsMoved, stampOrWhy } = await import("./src/tools/map-stamp.ts")
     const state = (s) => {
       if (s === undefined) return "no stamp"
       if ("unreadable" in s) return "unreadable"
       if (s.dirty) return "dirty"
       try { return inputsMoved(".", s.head, "HEAD").length > 0 ? "inputs moved" : "good" }
       catch { return "built from a commit this checkout does not have" }
     }
     for (const tiles of ["src/sim/map/monzone", "src/sim/map/cesena", "test-maps/lunigiana-l"])
       console.log(tiles, state(stampOrWhy(tiles)))'
   ```

   Any other before makes `pnpm map-diff` count what other commits moved too, which cost parts #19–#21 hours. Rebuild only a map that is not `good`. In a new stream's worktree, run `pnpm stream-setup` as [CODING_STANDARDS.md](../../../CODING_STANDARDS.md) step 1 says. Otherwise rebuild each such map in the background by its own command: `pnpm map` for monzone, `pnpm map --region cesena`, `pnpm map --region lunigiana-l`. Then copy the maps into your own worktree's `.research/`, where no other stream writes:

   ```sh
   mkdir -p .research/before && cp -R src/sim/map/monzone.bin src/sim/map/monzone src/sim/map/cesena.bin src/sim/map/cesena test-maps .research/before/
   ```

   Done when the check prints `good` for each map and `.research/before/` holds the three copies.

3. **Questions.** Ask the user these in one round, before any fetch or edit, so no later step stops to ask. A map part asks them in the `map-part` skill's opening round.
   - Leave to commit locally as each change is ready, unless the user's request already asks for commits: a build over uncommitted map inputs is stamped dirty. A push and a PR's merge still wait for the user ([commits-and-prs.md](../../../docs/standards/commits-and-prs.md)). Without the leave, the change stays uncommitted, so each of its builds is stamped dirty and `pnpm stream-setup` copies none of them.
   - If the change fetches `data/raw` again, whether to run `pnpm pin-raw` when the inputs are final ([Raw inputs](../../../docs/standards/map.md#every-map-change)).

   Then, if the change fetches, fetch as step 1 of [Changing the inputs](../../../docs/map-inputs.md#changing-the-inputs) says. Done when the user has answered each question, and the fetch tool has written the files or the change fetches nothing.

4. **Change and commit.** Make the change, meeting each rule of [Every map change](../../../docs/standards/map.md#every-map-change) it touches: a format version, pinned positions, a hand table. Commit it under step 3's leave. Done when the change is made and, under that leave, `git status --porcelain` lists no map input.

5. **Build each map once.** Start the three builds as one command in the background (AGENTS.md, Long runs):

   ```sh
   mkdir -p .research && { /usr/bin/time -l pnpm map && pnpm map --region cesena && pnpm map --region lunigiana-l; } > .research/maps.log 2>&1; echo $?
   ```

   Post a one-line status every few minutes until it exits. For a change to ordering ([Determinism](../../../docs/standards/map.md#every-map-change)), build Lunigiana a second time. Then `for f in src/sim/map/monzone.bin src/sim/map/monzone/*.bin; do gunzip -c $f; done | shasum` must print the same sum after each build. Done when the command prints 0 and step 2's check prints `good` for each map, or `dirty` without step 3's leave.

6. **Diff against the before.** Compare each map with its build before:

   ```sh
   pnpm map-diff .research/before/monzone.bin src/sim/map/monzone.bin
   pnpm map-diff .research/before/cesena.bin src/sim/map/cesena.bin
   pnpm map-diff .research/before/test-maps/lunigiana-l.bin test-maps/lunigiana-l.bin
   ```

   Its first two lines are the two maps' stamps: the first is the before step 2 checked, the second this build's. To accept the categories the change means to move, name them with `--except`. Done when every move printed is one the change means, and each map it means no move on exits 0. A move it does not mean is a bug: fix it from step 4.

7. **Look at it.** Draw each area the change moves into a file of its own: `node src/tools/preview-map.ts 1 minX,minY,maxX,maxY .research/<area>.png`. For Cesena, add `--region cesena` after the file name: the tool reads its other arguments by position. Done when you have opened each drawing and it shows the change and no other move.

8. **Check.** After each build, run `pnpm test:map` in the background as the quick loop. Fix each failure at its root cause. A fix to a map input is a new change, from step 4. Before the PR, run `pnpm check`, which ends in `pnpm test:map`, as [CODING_STANDARDS.md](../../../CODING_STANDARDS.md) step 5 says. Done when `pnpm check` exits 0 on the last build.

9. **PR.** When the user asks for the PR:
   - If the change fetched inputs, run `pnpm pin-raw` as the user agreed in step 3, then commit `data/raw.lock.json`, as steps 3 and 4 of [Changing the inputs](../../../docs/map-inputs.md#changing-the-inputs) say.
   - Fill in the headroom line of [the PR template](../../../.github/pull_request_template.md) from this branch's maps, each figure measured as its comment says. The build peak is the `maximum resident set size` in `.research/maps.log`, and the largest tile is the first `largestTile` there, Lunigiana's.
   - If the user declined `pnpm pin-raw`, the lock keeps fetched entries, and CI's `pnpm fetch-raw` fails on them. Open the PR as a draft that says its inputs wait for a pin, and offer that procedure's pin to a fork.
   - Put every other figure measured on one build in the PR body, never in the docs ([Figures](../../../docs/standards/map.md#every-map-change)).

   Done when `git status --short data/raw.lock.json` prints nothing, the headroom line holds no `__`, and the lock pins every fetched input or the draft PR says it waits for a pin.
