---
name: map-part
description: "Map part: a new part of a region, a test region or a biome, taken from its issue to its PR. Use when work starts on a part's issue (a new key in PARTS, src/tools/region.ts), on a test region, or on a biome's issue."
---

# Map part

A map part adds ground or a biome to the map. `<part>` below is its key in `PARTS` (`src/tools/region.ts`), and its scratch goes in `.research/<part>/`. Two branches change the steps:

- A **test region** is a key in `TEST_REGIONS` (`src/tools/region.ts`) with parts of its own, and `<part>` is its part's key. In step 2.1, add the region there instead of to `PARTS`. In step 3, fetch only the inputs [Test regions](../../../docs/map/test-regions.md) says it holds of its own. The game never loads it, so skip steps 0, 1.5 and 7, and build it with `pnpm map --region <key>` beside map-change's three maps.
- A **biome** adds no ground, and `<part>` names its scratch folder. Skip step 2, and of step 3 run only step 3.5, for each new source its issue names. Fetch each such source as map-change's step 3 says.

Each step meets the rules in [New map part or biome](../../../docs/standards/map.md#new-map-part-or-biome) and [Map checks for a part](../../../docs/standards/map-part-checks.md). Each tool's flags and output are in [Tools for parts and maps](../../../docs/map/tools.md). A part is a map change: the `map-change` skill ([SKILL.md](../map-change/SKILL.md)) keeps the before, builds each map, diffs it and checks it, and the steps below hand each build to it.

## Steps

<!-- Code comments cite steps 2.3, 3.1, 3.8 and 6.1 (`git grep -n -e "map-part skill" -e runbook src`): renumber them together. -->

0. **Headroom.** Read the headroom line of the newest merged PR whose line holds no `__`: `gh pr list --state merged --search '"Headroom after this change" in:body' --limit 5 --json number,body`. If no merged PR has a filled line, measure main's figures as the line's comment in [the PR template](../../../.github/pull_request_template.md) says. If a figure is short of the [Headroom](../../../docs/standards/map.md#new-map-part-or-biome) rule, file an engine issue. Done when each figure meets the rule, or that issue's PR has landed.

1. **Opening round.**
   1. Read the part's issue with its comments: `gh issue view <N> --comments`. Done when you have read the body and every comment.
   2. Read each item against the decisions settled since the issue was written: [docs/standards/map.md](../../../docs/standards/map.md), [docs/adr/](../../../docs/adr/) and [docs/map.md](../../../docs/map.md). A part issue can predate a decision that overrides it. Done when each item is marked as standing or as overridden, with the decision that overrides it.
   3. Ask the user every open product question in one round, before the first fetch. Name each conflict step 1.2 found. Ask map-change's step 3 questions in the same round: leave to commit locally on the part's branch and its streams' branches as each change is ready, and whether to run `pnpm pin-raw` once the part's inputs are final. A part needs that leave: its streams branch from a commit, step 10.1 brings in `origin/main`, and only a clean stamp shows step 10.2 whether that update moved a map input. If the user declines it, stop the part and tell them why. If the part needs a tool that is missing, name the issue that adds it and ask before you build it. Done when the user has answered every question and given the leave to commit.
   4. Keep the before, as map-change's step 2 says, before step 2.1 edits `PARTS`. Done when that step is done.
   5. Shoot the before at each seam the issue draws and at the issue's spots, on the dev server, as [playtest.md](../../../docs/standards/playtest.md) says: `pnpm playtest shots <url> .research/<part>/shots-before <name>:<x>,<y> … map`. Done when the folder holds a shot of each spot and of the full map.

2. **Scope.**
   1. Add the part to `PARTS`: its rectangles and the mask its issue asks for, each as [Adding a part](../../../docs/map/adding-a-part.md) says, the mask's ring as `<KEY>_MASK` in `src/tools/part-masks.ts` and the comment on how it was drawn in `region.ts`. Done when step 2.2 loads the region: `checkMask` throws on a bad mask there.
   2. Run `pnpm footprint-check <part>`. Done when it prints its report and writes `.research/<part>/footprint.json`.
   3. Have a critic read the report, and move the edges or bend the mask, as the [Footprint](../../../docs/standards/map.md#new-map-part-or-biome) rule says. Run step 2.2 again after each move. Done when the critic agrees and the edges meet the rule.

3. **Data coverage.** These fetches are map-change's step 3 for the part, its questions asked in step 1.3.
   1. Run `pnpm rt-index <part>`. Done when it writes `.research/<part>/index.json`.
   2. Run `pnpm pick-sheets <part> --write`. Done when the manifest, `data/parts/<part>.json`, lists the part's 2019 CTR sheets in `ctr`.
   3. Before the part's first `fetch-rt`, run `pnpm pick-lidar <part> --lots <lots> --write`, with the lots in the order the part's issue gives. Done when it reports the holes left for the terrain chain.
   4. Write the manifest's other entries by hand, `dtm10`, `ctr2009`, `ctr10k`, `dbt2k` and `sedimi`, each by its rule in [Adding a part](../../../docs/map/adding-a-part.md). Done when each entry holds what its rule names.
   5. Check each source's licence against [Data sources and requests](../../../docs/standards/map.md#data-sources-and-requests). Measure a canopy source new to the canopy's chain with the canopy gate first, as the canopy's steps in [Adding a part](../../../docs/map/adding-a-part.md) say, and ask the user about one that fails it. Done when each source is accepted, or the user has answered for it.
   6. If the part grows the region's box, fetch the earlier parts' grown tiles first, as [grown-box.md](grown-box.md) says. Done when each earlier part's fetches have exited 0, or the box does not grow.
   7. Fetch the part's inputs in the order [Adding a part](../../../docs/map/adding-a-part.md) gives and explains: `pnpm fetch-lig <part>` and `pnpm fetch-istat --region lunigiana` when its tiles hold Liguria's ground, then `pnpm fetch-osm <part>`, then `pnpm fetch-rt <part>`. Done when each has exited 0.
   8. Run `pnpm coverage <part>`. Done when it writes `.research/<part>/coverage.md`, the PR's table.
   9. Pin the part's canopy by the canopy's steps in [Adding a part](../../../docs/map/adding-a-part.md): `pnpm pick-canopy <part> --write`, then `pnpm fetch-rt <part> canopy`, then `node --test src/tools/__tests__/canopy.map-test.ts`. Done when that test passes.

4. **Streams.** If the part splits into streams, set them up as [streams.md](streams.md) says. Done when each stream's worktree is ready, or the part runs as one stream.

5. **Implement.** Make each change through map-change's steps 4 to 8: commit, build each map once, diff, look and check.
   1. In map-change's step 6, the moves the part means are the ones [its own data makes](../../../docs/standards/map-part-checks.md), and those of a rule fixed in step 5.2, on the maps the part leaves alone too ([Map checks for a part](../../../docs/standards/map-part-checks.md)). Done when each move `pnpm map-diff` prints is one of them, or a bug you have fixed.
   2. Fix each failure of `pnpm test:map` by a rule for every feature alike, as [Map checks for a part](../../../docs/standards/map-part-checks.md) says. After three rounds of such fixes, make each failure left a known limit, as that section says. Done when `pnpm test:map` passes, each known limit listed in its check.

6. **Hand tables.**
   1. Place the part's entries in each hand table as [Hand tables](../../../docs/standards/map.md#every-map-change) says: `STONE_CORES` (`stone-cores.ts`), `LANDMARKS` (`districts.ts`), a watercourse whose channel the terrain does not show (`MEASURED` in `water-sizes.ts`), the district discs, the piste widths (`PISTE_WIDTHS` and `PISTE_LEGS` in `pistes.ts`) where the part holds downhill pistes, and `VILLAGES` (`src/sim/map/__tests__/map.map-test.ts`) as the [Villages](../../../docs/standards/map.md#new-map-part-or-biome) rule says. `pnpm ortho <x0>,<y0>,<x1>,<y1>` draws an orthophoto crop with the built map over it. Done when each table holds the part's entries, each with its comment.
   2. Have an independent verifier, an agent that did not place them, re-measure three random entries of each table. Done when its measures match, or each entry it disputes is fixed.
   3. Build the tables, which are map inputs, through map-change's steps 4 to 8. Done when map-change's step 8 is done.

7. **Verify.**
   1. Shoot the after at step 1.5's spots: `pnpm playtest shots <url> .research/<part>/shots-after <name>:<x>,<y> … map`. Done when each after shot sits beside its before.
   2. Measure the start on a production build (`pnpm build`, then `pnpm preview`), three runs of `pnpm perf <url>`. Measure the heap standing in the part's towns too, with `pnpm perf <url> --at x,y` on a production build with `gta` turned on in a copy of `main.ts`, as the `pnpm playtest` entry in [Tools for parts and maps](../../../docs/map/tools.md) says: a dev build's heap reads high. Done when each figure is within its [scale limit](../../../docs/standards/map.md#scale-limits) and its [start-up budget](../../../docs/architecture/start-up-budgets.md).
   3. If the part adds relief, check the far plane, the shadow casters and the clear colour with a script in `.research/<part>/`, as the [Relief](../../../docs/standards/map.md#new-map-part-or-biome) rule says and [Rendering](../../../docs/architecture/render-schedule.md) shows for the Cisa's and Zeri's parts: cast `shadowFit`'s rays over the part's coarse nodes in play, at 8 yaws on a 1920 × 1080 screen at the widest zoom. Done when the deepest ground in view lies inside `FAR`, the ground shown at the 20° sun floor lies inside `followSun`'s box, and no ray crosses the box's edge and apron above the ground.

8. **Review.** Review the branch as [commits-and-prs.md](../../../docs/standards/commits-and-prs.md) says for big changes: each lens by its own agent, then a skeptic agent on each finding. Fix each finding the skeptic confirms, each bug fix with its test proved red first ([CODING_STANDARDS.md](../../../CODING_STANDARDS.md) step 3). Done when every confirmed finding is fixed.

9. **Docs.** Write the docs once, against the part's last build: its region, sources and rules in the topic files [docs/map.md](../../../docs/map.md) lists (the region in [parts.md](../../../docs/map/parts.md)), its places in [docs/places.md](../../../docs/places.md), the README's figure for the map's area, and each new source's credits as [Records and credits](../../../docs/standards/map.md#data-sources-and-requests) says, each figure as [Figures](../../../docs/standards/map.md#every-map-change) says. List each known limit as [Map checks for a part](../../../docs/standards/map-part-checks.md) says. Done when `pnpm test` passes its link check, and `git grep` finds each name you changed only in its new sense.

10. **PR.**
    1. Bring the branch up to `origin/main`: rebase it before its first push, and merge `origin/main` into it after. Done when `git rev-list --count HEAD..origin/main` prints 0 after `git fetch origin`.
    2. Run `pnpm maps`. If a map is not `up to date`, the update moved a map input: check again through map-change's step 8, then measure again as step 7.2 says. Done when `pnpm maps` says `up to date` for each map and `pnpm check` has exited 0 on those builds.
    3. Run map-change's step 9: pin the inputs as the user agreed in step 1.3, and fill in the headroom line. Done as that step says.
    4. When the user asks for the PR, open it from `.github/pull_request_template.md` with what the [PR](../../../docs/standards/map.md#new-map-part-or-biome) rule lists. Done when the body holds each item of the rule.
    5. Read the Pullfrog bot's review on the PR, and fix each finding that holds. Done when CI is green and each finding that holds is fixed.
