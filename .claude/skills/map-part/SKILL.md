---
name: map-part
description: "Map part: a new part of a region, a test region or a biome, taken from its issue to its PR. Use when work starts on a part's issue (a new key in PARTS, src/tools/region.ts), on a test region, or on a biome's issue."
---

# Map part

A map part adds ground or a biome to the map. `<part>` below is its key in `PARTS` (`src/tools/region.ts`), and its scratch goes in `.research/<part>/`.

Each step meets the rules in [New map part or biome](../../../docs/standards/map.md#new-map-part-or-biome) and [Map checks for a part](../../../docs/standards/map.md#map-checks-for-a-part). Each tool's flags and output are in [Adding a part](../../../docs/map.md#adding-a-part). A part is a map change: the `map-change` skill ([SKILL.md](../map-change/SKILL.md)) keeps the before, builds each map, diffs it and checks it, and the steps below hand each build to it.

## Steps

<!-- Code comments cite these numbers (step 2.3, 3.1, 3.8, 6.1): renumber them together. -->

0. **Headroom.** Read the headroom line in the last map PR's body: `gh pr view <PR> --json body --jq .body`. If a figure is short of the [Headroom](../../../docs/standards/map.md#new-map-part-or-biome) rule, file an engine issue. Done when each figure meets the rule, or that issue's PR has landed.

1. **Opening round.**
   1. Read the part's issue with its comments: `gh issue view <N> --comments`. Done when you have read the body and every comment.
   2. Read each item against the decisions settled since the issue was written: [docs/standards/map.md](../../../docs/standards/map.md), [docs/adr/](../../../docs/adr/) and [docs/map.md](../../../docs/map.md). A part issue can predate a decision that overrides it. Done when each item is marked as standing or as overridden, with the decision that overrides it.
   3. Ask the user every open product question in one round, before the first fetch. Name each conflict step 1.2 found. Ask whether to run `pnpm pin-raw` once the part's inputs are final ([Raw inputs](../../../docs/standards/map.md#every-map-change)). If the part needs a tool that is missing, name the issue that adds it and ask before you build it. Done when the user has answered every question.
   4. Keep the before, as map-change's step 2 says, before step 2.1 edits `PARTS`. Done when that step is done.
   5. Shoot the before at each seam the issue draws and at the issue's spots, on the dev server, as [playtest.md](../../../docs/standards/playtest.md) says: `pnpm playtest shots <url> .research/<part>/shots-before <name>:<x>,<y> … map`. Done when the folder holds a shot of each spot and of the full map.

2. **Scope.**
   1. Add the part to `PARTS`: its rectangles and the mask its issue asks for, each as [Adding a part](../../../docs/map.md#adding-a-part) says. Done when step 2.2 loads the region: `checkMask` throws on a bad mask there.
   2. Run `pnpm footprint-check <part>`. Done when it prints its report and writes `.research/<part>/footprint.json`.
   3. Have a critic read the report, and move the edges or bend the mask, as the [Footprint](../../../docs/standards/map.md#new-map-part-or-biome) rule says. Run step 2.2 again after each move. Done when the critic agrees and the edges meet the rule.

3. **Data coverage.** These fetches are map-change's step 3 for the part, its question asked in step 1.3.
   1. Run `pnpm rt-index <part>`. Done when it writes `.research/<part>/index.json`.
   2. Run `pnpm pick-sheets <part> --write`. Done when the manifest, `data/parts/<part>.json`, lists the part's 2019 CTR sheets in `ctr`.
   3. Before the part's first `fetch-rt`, run `pnpm pick-lidar <part> --lots <lots> --write`, with the lots in the order the part's issue gives. Done when it reports the holes left for the terrain chain.
   4. Write the manifest's other lists by hand, `dtm10`, `ctr2009`, `ctr10k` and `dbt2k`, each by its rule in [Adding a part](../../../docs/map.md#adding-a-part). Done when each list holds what its rule names.
   5. Check each source's licence against [Data sources and requests](../../../docs/standards/map.md#data-sources-and-requests). Done when each source is accepted, or the user has answered for it.
   6. If the part grows the region's box, fetch the earlier parts' grown tiles first, as [grown-box.md](grown-box.md) says. Done when each earlier part's `fetch-lig` and `fetch-rt` have exited 0, or the box does not grow.
   7. Fetch the part's inputs in the order [Adding a part](../../../docs/map.md#adding-a-part) gives and explains: `pnpm fetch-lig <part>` when its tiles hold Liguria's ground, then `pnpm fetch-osm <part>`, then `pnpm fetch-rt <part>`. Done when each has exited 0.
   8. Run `pnpm coverage <part>`. Done when it writes `.research/<part>/coverage.md`, the PR's table.

4. **Streams.** If the part splits into streams, set them up as [streams.md](streams.md) says. Done when each stream's worktree is ready, or the part runs as one stream.

5. **Implement.** Make each change through map-change's steps 4 to 8: commit, build each map once, diff, look and check.
   1. In map-change's step 6, the moves the part means are the ones [its own data makes](../../../docs/standards/map.md#map-checks-for-a-part). Done when each move `pnpm map-diff` prints is one of them, or a bug you have fixed.
   2. Fix each failure of `pnpm test:map` by a rule for every feature alike, as [Map checks for a part](../../../docs/standards/map.md#map-checks-for-a-part) says. After three rounds of such fixes, make each failure left a known limit, as that section says. Done when `pnpm test:map` passes, each known limit listed in its check.

6. **Hand tables.**
   1. Place the part's entries in each hand table as [Hand tables](../../../docs/standards/map.md#every-map-change) says: `STONE_CORES` (`stone-cores.ts`), `LANDMARKS` (`districts.ts`), the stream widths (`water-sizes.ts`), the district discs, and `VILLAGES` (`src/sim/map/__tests__/map.map-test.ts`) as the [Villages](../../../docs/standards/map.md#new-map-part-or-biome) rule says. `pnpm ortho <x0>,<y0>,<x1>,<y1>` draws an orthophoto crop with the built map over it. Done when each table holds the part's entries, each with its comment.
   2. Have an independent verifier, an agent that did not place them, re-measure three random entries of each table. Done when its measures match, or each entry it disputes is fixed.
   3. Build the tables, which are map inputs, through map-change's steps 4 to 8. Done when map-change's step 8 is done.

7. **Verify.**
   1. Shoot the after at step 1.5's spots: `pnpm playtest shots <url> .research/<part>/shots-after <name>:<x>,<y> … map`. Done when each after shot sits beside its before.
   2. Measure the start on a production build (`pnpm build`, then `pnpm preview`), three runs of each: `pnpm perf <url> --desktop`, and `pnpm perf <url>` on the phone profile. Measure the heap standing in the part's towns too, with `pnpm perf <url> --desktop --at x,y` on the dev server. Done when each figure is within its [scale limit](../../../docs/standards/map.md#scale-limits) and its [start-up budget](../../../docs/architecture.md#start-up-budgets), and the phone breaks no budget main holds.
   3. If the part adds relief, check the far plane and the shadow casters in the after shots. Done when both meet the [Relief](../../../docs/standards/map.md#new-map-part-or-biome) rule.

8. **Review.** Review the branch as [commits-and-prs.md](../../../docs/standards/commits-and-prs.md) says for big changes: each lens by its own agent, then a skeptic agent on each finding. Fix each finding the skeptic confirms, each bug fix with its test proved red first ([CODING_STANDARDS.md](../../../CODING_STANDARDS.md) step 3). Done when every confirmed finding is fixed.

9. **Docs.** Write the docs once, against the part's last build: its region, sources and rules in [docs/map.md](../../../docs/map.md), the README's coverage, and each new source's credits as [Records and credits](../../../docs/standards/map.md#data-sources-and-requests) says, each figure as [Figures](../../../docs/standards/map.md#every-map-change) says. List each known limit as [Map checks for a part](../../../docs/standards/map.md#map-checks-for-a-part) says. Done when `pnpm test` passes its link check, and `git grep` finds each name you changed only in its new sense.

10. **PR.**
    1. Bring the branch up to `origin/main`: rebase it before its first push, and merge `origin/main` into it after. Done when `git rev-list --count HEAD..origin/main` prints 0 after `git fetch origin`.
    2. Run map-change's step 9: pin the inputs as the user agreed in step 1.3, and fill in the headroom line. Done as that step says.
    3. When the user asks for the PR, open it from `.github/pull_request_template.md` with what the [PR](../../../docs/standards/map.md#new-map-part-or-biome) rule lists. Done when the body holds each item of the rule.
    4. Read the Pullfrog bot's review on the PR, and fix each finding that holds. Done when CI is green and each finding that holds is fixed.
