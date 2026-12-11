---
name: map-change
description: "Map change: a change that can move what a built map holds. Use when a change touches the map build in src/tools or the sim and render code it imports, a part's manifest in data/parts, or data/raw.lock.json and the fetched inputs. Code the build never imports, such as the HUD or the audio, is outside it."
---

# Map change

A map change is a change to a map input ([GLOSSARY.md](../../../GLOSSARY.md)). Each step meets the rules in [Every map change](../../../docs/standards/map.md#every-map-change). Each tool's flags and output are in [Checks and tools](../../../docs/map.md#checks-and-tools).

## Steps

1. **Scope.** List the map inputs:

   ```sh
   node --input-type=module -e 'const { mapInputs } = await import("./src/tools/map-key.ts"); console.log(mapInputs().join("\n"))'
   ```

   Done when a file the change touches is in the list, or the change adds a part's manifest or a file the build will import. Otherwise the change is no map change, and this skill ends here.

2. **Keep the before.** Before your first edit to a map input, check each built map's map stamp. A before must be clean and built from a commit whose map inputs equal HEAD's, the test `pnpm stream-setup` applies:

   ```sh
   node --input-type=module -e '
     const { inputsMoved, readStamp } = await import("./src/tools/map-stamp.ts")
     for (const tiles of ["src/sim/map/monzone", "src/sim/map/cesena", "test-maps/lunigiana-l"]) {
       const s = readStamp(tiles)
       const moved = s === undefined || s.dirty ? [] : inputsMoved(".", s.head, "HEAD")
       console.log(tiles, s === undefined ? "no stamp" : s.dirty ? "dirty" : moved.length > 0 ? "inputs moved" : "good")
     }'
   ```

   Any other before makes `pnpm map-diff` count what other commits moved too, which cost parts #19–#21 hours. Rebuild only a map that is not `good`. In a new stream's worktree, run `pnpm stream-setup` as [CODING_STANDARDS.md](../../../CODING_STANDARDS.md) step 1 says. Otherwise run `pnpm maps` in the background. Then copy the maps into your own worktree's `.research/`, where no other stream writes:

   ```sh
   mkdir -p .research/before && cp -R src/sim/map/monzone.bin src/sim/map/monzone src/sim/map/cesena.bin src/sim/map/cesena test-maps .research/before/
   ```

   Done when the check prints `good` for each map and `.research/before/` holds the three copies.

3. **Fetched inputs.** If the change fetches `data/raw` again, ask the user once whether to run `pnpm pin-raw` when the inputs are final ([Raw inputs](../../../docs/standards/map.md#every-map-change)). A map part asks it in the `map-part` skill's opening round. Then fetch as step 1 of "To change the inputs" in the README's [Rebuilding the map](../../../README.md#rebuilding-the-map) says. Done when the user has answered and the fetch tool has written the files.

4. **Change and commit.** Make the change, meeting each rule of [Every map change](../../../docs/standards/map.md#every-map-change) it touches: a format version, pinned positions, a hand table. Commit it: a build over uncommitted map inputs is stamped dirty. Done when `git status --porcelain` lists no map input.

5. **Build each map once.** Start the three builds as one command in the background (AGENTS.md, Long runs):

   ```sh
   mkdir -p .research && { /usr/bin/time -l pnpm map && pnpm map --region cesena && pnpm map --region lunigiana-l; } > .research/maps.log 2>&1; echo $?
   ```

   Post a one-line status every few minutes until it exits. For a change to ordering ([Determinism](../../../docs/standards/map.md#every-map-change)), build Lunigiana a second time. Then `for f in src/sim/map/monzone.bin src/sim/map/monzone/*.bin; do gunzip -c $f; done | shasum` must print the same sum after each build. Done when the command prints 0 and each map's `stamp.json` names HEAD with `"dirty": false`.

6. **Diff against the before.** Compare each map with its build before:

   ```sh
   pnpm map-diff .research/before/monzone.bin src/sim/map/monzone.bin
   pnpm map-diff .research/before/cesena.bin src/sim/map/cesena.bin
   pnpm map-diff .research/before/test-maps/lunigiana-l.bin test-maps/lunigiana-l.bin
   ```

   Its first two lines are the two maps' stamps: the first is the before step 2 checked, the second names HEAD. To accept the categories the change means to move, name them with `--except`. Done when each map the change leaves alone exits 0, and every move printed is one the change means. A move it does not mean is a bug: fix it from step 4.

7. **Look at it.** Draw each area the change moves: `node src/tools/preview-map.ts 1 minX,minY,maxX,maxY` writes `.research/map-preview.png` (`--region cesena` for Cesena). Done when you have opened each drawing and it shows the change and no other move.

8. **Check.** After each build, run `pnpm test:map` in the background as the quick loop. Fix each failure at its root cause. A fix to a map input is a new change, from step 4. Before the PR, run `pnpm check`, which ends in `pnpm test:map`, as [CODING_STANDARDS.md](../../../CODING_STANDARDS.md) step 5 says. Done when `pnpm check` exits 0 on the last build.

9. **PR.** When the user asks for the PR:
   - If the change fetched inputs, run `pnpm pin-raw` as the user agreed in step 3, then commit `data/raw.lock.json`, as steps 3 and 4 of the README's procedure say.
   - Fill in the headroom line of [the PR template](../../../.github/pull_request_template.md) from this branch's maps, each figure measured as its comment says. The build peak is the `maximum resident set size` in `.research/maps.log`, and the largest tile is the first `largestTile` there, Lunigiana's.
   - Put every other figure measured on one build in the PR body, never in the docs ([Figures](../../../docs/standards/map.md#every-map-change)).

   Done when `git status --short data/raw.lock.json` prints nothing and the headroom line holds no `__`.
