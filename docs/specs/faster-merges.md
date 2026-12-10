# Faster merges, nothing untested in production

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
- A run takes about 22 min when it restores the maps from the cache and 50 to 100 min when it
  builds them.
- #148's run took 100 min: the map build 28 min (Lunigiana 26, the other three regions under a
  minute each), `pnpm test:map` 37 min, `pnpm test:long` 5, `pnpm test` 3.4, all in one job, then
  the arm64 build 25 min in the `reproducible` job, which waits for `check` though it reads nothing
  from it.
- `pnpm test:map` took 4 min on 2026-11-18 and 19 to 37 min since, and grows with every map part:
  its 249 tests take 99 CPU-minutes on the runner's 4 cores. One alone takes 23.5 min ("the ground,
  the surface and the water read from the tiles answer as the whole map's broad phases did"), the
  four slowest 50 min.
- Pages deploys on every push to `main` without waiting for CI on that commit: 02dfccb7 deployed at
  12:11 and its CI passed at 12:52.
- A run on `main` cannot restore the caches a pull request's run saved (GitHub scopes them to
  `refs/pull/N/merge`), so `main`'s CI and Pages each fetch the raw inputs and build the maps again
  after every merge that changes them. On the merges of #140 (d8c469c0) and #148 (c848af61) both
  failed in `pnpm fetch-raw` with `HTTP 403: API rate limit exceeded for installation`, so
  production still served 02dfccb7 on 2026-12-10.

## Done-check

`pnpm ci-times` (`src/tools/ci-times.ts`) passes: the median successful pull request run takes at
most 12 min when it restores the maps and at most 40 min when it builds them, and no github-pages
deployment went out before a passing `check` on its commit. Each unit runs it with `--since` set to
the day it merged.

Baseline, 2026-12-10, exit 1:

```text
maps restored: median 26.6 min over 3 runs, slowest 32.8 (target 12): FAIL
maps built: median 50.0 min over 17 runs, slowest 100.1 (target 40): FAIL
deployments before a passing check: 02dfccb7, 135be4ba, 25b0ddd1, 58a5bba2, bc5d4dab, bbc2c4bd, 48037889, 96461f56, c6d01d05, 2c71876c, 631ff033, 8c07c6aa, dbbddd0f, 990f3531, 99dc57e5, 535e919a, c72d26c9, 696b1720: FAIL
```

## Decisions

All reversible; none breaks anything outside the repository.

1. **Production reuses the pull request's tested maps** (the user's choice, 2026-12-10). After a
   merge, `main`'s run compares its tree with the tree the pull request's last run tested, which
   squash merges and the ruleset's "up to date" rule make equal, and when they match downloads that
   run's maps and deploys them. When they differ (a deploy key's push, say), `main` runs the whole
   CI first.
2. **The required check keeps its name.** The last job of the new graph is called `check` and
   fails when any job before it failed or was cancelled, so the ruleset stays as it is.
3. **The map checks start in 4 shards** (`node --test --test-shard=i/4`), one runner each.
4. **One job fetches the raw inputs per run** and hands them to both map builds, so running the two
   builds side by side does not double the calls that hit the rate limit.
5. **Auto-merge stays off.** The user can turn it on to merge on green; an agent never arms it
   unasked.

Rejected:

- **A merge queue.** It adds a CI run to every pull request, and its caches are scoped to its own
  temporary branches, so `main` still could not restore them. Revisit when pull requests collide on
  `main` most days.
- **Sampling the map checks on pull requests.** It weakens the gate this plan keeps whole.
- **Larger runners.** They cost money; standard runners are free for a public repository, so
  parallel jobs cost nothing.

## Units

In order. Each is one draft pull request, and builds its check first.

1. **Parallel CI.** `ci.yml` runs side by side: the format, type and lint checks; the raw inputs;
   the x64 maps; the arm64 maps (`reproducible`, only when the maps' key misses the cache);
   `pnpm test`; `pnpm test:long`; and the 4 map shards, which read the x64 maps as an artifact. The
   last job, `check`, needs them all and compares the two builds' hashes. Check: a commit that
   breaks one map test turns `check` red and its revert turns it green, and `pnpm ci-times --since`
   shows the built median down by the arm64 build's 20 to 25 min. It also measures each shard and
   each slow test alone on a runner, which sets unit 4's scope.
2. **Deploy only what CI tested.** The Pages deploy moves into `ci.yml` as a job after `check` on
   `main`, by decision 1, and `main` saves the maps and raw caches in its own scope, so the next
   pull requests restore them. Check: `pnpm ci-times --since` reports no deployment before a
   passing check; the first deploy after a merge goes out within 10 min of it, with the same maps
   hash the pull request's run logged.
3. **Fetch only what the cache lacks.** The raw cache restores the newest raw cache when the lock's
   key misses (`restore-keys`), deletes the files the lock no longer lists, and `pnpm fetch-raw`
   downloads the rest. Check: on a pull request that pins a new part, the log shows only that part's
   files downloaded, and `data/raw` holds no file the lock does not list.
4. **Faster map checks.** Split or speed up the slowest map tests until no shard runs past 8 min on
   a runner, with every assertion kept: the test count and what each test checks stay the same or
   grow. Check: unit 1's per-shard times, before and after, and `pnpm ci-times --since` passing the
   12 min target.
5. **Markdown-only pull requests** skip the maps and the tests; `check` still reports. Check: such
   a pull request's `check` passes within 3 min, and one that also touches a `.ts` file runs
   everything.
6. **A parallel map build**, only when `pnpm ci-times` still misses the 40 min target after units
   1 to 4: Lunigiana's tiles built on the runner's 4 cores, the same bytes on arm64 and x64. Check:
   the `reproducible` job's hashes match and the build takes at most half its 26 min.

Each unit updates the docs that describe CI: [architecture.md](../architecture.md)'s checks, the
Pinned inputs and CI section of [map.md](../map.md#pinned-inputs-and-ci), and the README's scripts.
