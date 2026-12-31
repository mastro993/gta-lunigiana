# Faster merges, nothing untested in production

**Status:** units 1–5 are built; unit 6, the parallel map build, is not. The times below are those of
2026-12-10, before it. What CI does now is in [Checks and CI](../architecture/checks.md#ci) and
[Pinned inputs and CI](../map/raw-inputs.md).

## Goal

Pull requests merge sooner because CI's wall time drops. Every check still runs before a merge, and
production only serves a commit whose checks passed, built from the maps those checks tested. The
speed comes from parallel jobs and from cutting work CI does twice, never from dropping or sampling
a check.

## Where the time goes

Measured on 2026-12-10 over the 80 newest merged pull requests and the 100 newest CI runs:

- The user merges minutes after CI turns green. A pull request waits 1.6 h from open to merge at
  the median and 11.2 h at the 90th percentile, and CI runs 1 to 6 times on each, so CI's wall
  time is the critical path.
- Over the 100 newest runs of every kind, a run took 21.7 min at the median and 65.2 min at the
  90th percentile. Of the 20 newest successful pull request runs, the 3 that restored the maps from
  the cache took 26.6 min at the median, and the 17 that built them 50.0 min, the slowest 100.1.
- #148's run took 100 min: the map build 28 min (Lunigiana 26, the other three regions under a
  minute each), `pnpm test:map` 37 min, `pnpm test:long` 5, `pnpm test` 3.4, all in one job, then
  the arm64 build 25 min in the `reproducible` job, which waits for `check` though it reads nothing
  from it.
- `pnpm test:map` took 4 min on 2026-11-18 and 19 to 37 min since, and grows with every map part:
  its 249 tests take 99 CPU-minutes on the runner's 4 cores. One alone takes 23.5 min ("the ground,
  the surface and the water read from the tiles answer as the whole map's broad phases did"), the
  four slowest 50 min.
- Pages deploys on every push to `main` without waiting for CI on that commit: on 2026-12-09,
  02dfccb7's Pages run finished at 12:11 UTC and its CI at 12:52 UTC.
- A run on `main` cannot restore the caches a pull request's run saved (GitHub scopes them to
  `refs/pull/N/merge`), so `main`'s CI and Pages each fetch the raw inputs and build the maps again
  after every merge that changes them. On the merges of #140 (d8c469c0) and #148 (c848af61) both
  failed in `pnpm fetch-raw` with `HTTP 403: API rate limit exceeded for installation`, so
  production still served 02dfccb7 on 2026-12-10.

## Done-check

`pnpm ci-times` (`src/tools/ci-times.ts`) passes: over at least 3 successful pull request runs of
each kind, the median takes at most 12 min when it restores the maps and at most 40 min when it
builds them; at least one github-pages deployment served; and none went out before a passing
`check` on its commit. Runs that checked Markdown alone (every map test skipped) stay out of both
medians. After a change lands, run it with `--since` set to the day it merged, once enough pull
requests have run since: a kind with fewer than 3 runs fails.

Baseline, 2026-12-10, exit 1:

```text
maps restored: median 26.6 min over 3 runs, slowest 32.8 (target 12): FAIL
maps built: median 50.0 min over 17 runs, slowest 100.1 (target 40): FAIL
deployments before a passing check: 02dfccb7, 135be4ba, 25b0ddd1, 58a5bba2, bc5d4dab, bbc2c4bd, 48037889, 96461f56, c6d01d05, 2c71876c, 631ff033, 8c07c6aa, dbbddd0f, 990f3531, 99dc57e5, 535e919a, c72d26c9, 696b1720: FAIL
```

## Decisions

All reversible; none breaks anything outside the repository.

1. **Production reuses the pull request's tested maps** (the user's choice, 2026-12-10). A pull
   request's run that passes uploads `tested-<tree>`. After a merge, `main`'s run finds the merged
   pull request's last successful run (`src/tools/ci-plan.ts`) and, when that run tested `main`'s
   tree, which squash merges and the ruleset's "up to date" rule make so, copies its maps and raw
   inputs into `main`'s caches and deploys them. When it tested another tree (a deploy key's push,
   say), `main` runs the whole CI first. Looking the run up through the merged pull request's head
   commit, never by the artifact's name alone, keeps another pull request's run from posing as it.
2. **The required check keeps its name.** The last job of the new graph is called `check` and
   fails when any job before it failed or was cancelled, so the ruleset stays as it is.
3. **The map checks run in 6 shards** (`node --test --test-shard=i/6`), one runner each. #152 ran
   4; after unit 4, the files' times alone on a Mac (2.4 times faster than a runner on #152's runs)
   put the slowest shard near 10.5 min with 4, 7.4 with 6 and 5.5 with 8, and 8 would let two
   runs' jobs pass the 20 a free account runs at once.
4. **One job fetches the raw inputs per run** and hands them to both map builds, so running the two
   builds side by side does not double the calls that hit the rate limit.
5. **Auto-merge stays off.** The user can turn it on to merge on green; an agent never arms it
   unasked.

Rejected:

- **A merge queue.** GitHub offers one only on repositories an organization owns
  ([its docs](https://github.com/github/docs/blob/main/data/reusables/gated-features/merge-queue.md)),
  and a personal account owns this one, so it would have to move to an organization first. A queue
  also adds a CI run to every pull request, and its caches are scoped to its own temporary branches,
  so `main` still could not restore them. Revisit when pull requests collide on `main` most days.
- **Sampling the map checks on pull requests.** It weakens the gate this plan keeps whole.
- **Larger runners.** They cost money; standard runners are free for a public repository, so
  parallel jobs cost nothing.

## Units

Units 1 to 3 and 5 landed in #152 (2026-12-10), on the user's ask; unit 4 lands in its own pull
request, as it touches the tests rather than CI; unit 6 waits on `pnpm ci-times` after them. On
#152's runs a run that built the maps took about 41 min (from 50.0 at the median before) and one
that restored them 16.6 and 22.9 min (from 26.6), the 4 shards taking 4 to 21 min each.

1. **Parallel CI.** `ci.yml` runs side by side: the format and type checks; the raw inputs; the
   x64 maps; the arm64 maps (`reproducible`, only when the maps' key misses the cache); lint and
   `pnpm test`; `pnpm test:long`; and the map shards, which read the x64 maps as an artifact. The
   last job, `check`, needs them all and compares the two builds' hashes. Check: a commit that
   breaks one map test turns `check` red and its revert turns it green, and `pnpm ci-times --since`
   shows the built median down by the arm64 build's 20 to 25 min. It also measures each shard and
   each slow test alone on a runner, which sets unit 4's scope.
2. **Deploy only what CI tested.** The Pages deploy moves into `ci.yml` as a job after `check` on
   `main`, by decision 1, and `main` saves the maps and raw caches in its own scope, so the next
   pull requests restore them. Check: `pnpm ci-times --since` reports no deployment before a
   passing check; the first deploy after a merge goes out within 10 min of it, its `plan` job
   naming the pull request's run whose maps it deploys.
3. **Fetch only what the cache lacks.** The raw cache restores the newest raw cache when the lock's
   key misses (`restore-keys`), deletes the files the lock no longer lists, and `pnpm fetch-raw`
   downloads the rest. Check: on a pull request that pins a new part, the log shows only that part's
   files downloaded, and `data/raw` holds no file the lock does not list.
4. **Faster map checks.** Split or speed up the slowest map tests until no shard runs past 8 min on
   a runner, with every assertion kept: the test count and what each test checks stay the same or
   grow. The ground check runs in 16 slices and the chunk tiles' spot check in 4, and the water
   areas, terrain seams and tunnels checks do the same comparisons with less repeated work: the
   slowest file alone on a Mac went from 611 s to 98 s, and `pnpm test:map` from 768 s to 376 s,
   249 tests to 267. Check: unit 1's per-shard times, before and after, and `pnpm ci-times --since` passing the
   12 min target.
5. **Markdown-only pull requests** skip the long and the map tests; lint and `pnpm test` still
   run, since two tests read README.md, and `check` still reports. Check: such a pull request's
   `check` passes within 8 min, and one that also touches a `.ts` file runs everything.
6. **A parallel map build**, only when `pnpm ci-times` still misses the 40 min target after units
   1 to 4: Lunigiana's tiles built on the runner's 4 cores, the same bytes on arm64 and x64. Check:
   the `reproducible` job's hashes match and the build takes at most half its 26 min.

7. **Nothing done twice** (2026-12-29, on the user's ask). `pnpm ci-times`' targets were missed again: a
   run that built the maps took 64 and 69 min, 47 of them the three maps one after another, and 27 of
   the 69 commits before it that touched a map input rebuilt every map for nothing, or for the baked
   tables alone. Maps and cuts are kept by what they are built from ([One build a map](../map/one-build-a-map.md)),
   the build runs its stages and regions side by side (unit 6), and a slow test file is skipped when
   it passed on the same code and files
   ([ADR 0015](../adr/0015-keep-the-passes-of-slow-tests.md)). Every check still holds for every
   merge: a kept pass is that check's own answer for the same inputs. It replaces decision 1's copy into
   `main`'s caches, as an artifact serves every branch, and decision 3's shards: 7 now take the long and
   the map checks left to run, split by time. Check: `pnpm ci-times --since`
   passing both targets.

Each unit updates the docs that describe CI: [architecture.md](../architecture.md)'s checks, the
Pinned inputs and CI section of [map.md](../map/raw-inputs.md), and the README's scripts.
