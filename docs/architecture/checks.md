# Checks and CI

`pnpm check` runs the format, type, lint, test, long-test and map-test gates in that order; CI runs
them as jobs side by side ([CI](#ci)), and git hooks run the first three before a commit or push.
The lint and the tests read the built maps, which are not in git: CI takes them from the runs before,
or builds them from the pinned inputs and checks a second build on another runner matches
([map.md](../map/raw-inputs.md)).

- `oxfmt --check` (`.oxfmtrc.json`): no semicolons, double quotes, 100 columns, sorted imports,
  over the code, JSON, YAML, HTML and CSS. Markdown is skipped: oxfmt pads every table cell to
  its column's width, which turns the docs' long tables into rows hundreds of characters wide,
  and the docs keep their own wrapping (see CODING_STANDARDS.md). `pnpm format` rewrites the
  files.
- `tsc`: strict TypeScript with `noUncheckedIndexedAccess`, no emit.
- `oxlint --deny-warnings --report-unused-disable-directives` (`.oxlintrc.json`), type-aware
  through `oxlint-tsgolint`:
  - the `correctness`, `suspicious`, `perf` and `pedantic` categories as errors, minus the rules
    whose fix would change behaviour (`| 0` wraps to int32 in the seeded generators,
    `Math.trunc` does not), that misread the code's idioms, or that only restyle it; each turned
    off with its reason beside it in the config;
  - a few style rules on top: `eqeqeq`, `prefer-const`, `object-shorthand`, `prefer-template`,
    inline `type` imports, `no-explicit-any`, `prefer-optional-chain`, `prefer-nullish-coalescing`
    (a string's `||` still treats `""` as absent), `switch-exhaustiveness-check`,
    `import/no-cycle` and `node:` imports;
  - `max-lines` at 500 code lines a module, blank lines and comments not counted (tests exempt);
    five modules over it when the limit came down from 700 keep 700 in an override until each is
    split (`src/sim/testing.ts`, `src/sim/systems/perceive.ts`, `src/sim/systems/traffic.ts`,
    `src/tools/features.ts`, `src/tools/region.ts`), and the list only shrinks;
  - `node:test`'s `test` and `describe` may float their promises; any other promise is awaited or
    `void`ed;
  - the Ritmo plugin everywhere: `handle-tick-result`, `prefix-descriptor-and-system-names`,
    `use-cell-value`;
  - the project's own plugins in `lint/`, one file each, named after its plugin (a unique name,
    never a shared project-wide one): `test-files/in-tests-folder` (`lint/test-files.ts`) fails a
    `*.test.ts` or `*.map-test.ts` that does not sit directly in a `__tests__` folder;
  - in `src/sim/**`: `use-clock-for-time`, `use-random-for-randomness`, `use-ops-for-math`,
    `keep-simulation-headless`, `no-infinity-in-simulation-data`, and a ban on importing
    `render`, `hud`, `audio` or `main.ts`;
  - in `src/audio/**`: a ban on importing `hud` or `main.ts` (they wire the audio host, never the
    reverse).

  A rule broken on purpose takes an `oxlint-disable-next-line <rule> -- <reason>` comment.
- `ritmo-devtools lint src/lint.ts`: loads `lintTarget` and lints the `setup`, `update` and
  (described, not run) `render` and `audio` schedules. Any warning fails: without the audio schedule
  described, `Cry`, which no sim system reads, would be `event-never-read` (`CrashDamage`,
  `Perceive` and `Startle` read `Impact` in `update`, `Perceive` and `Animals` read `Honk` and
  `Whistle`, which the audio's `Hear` reads too; `Lightning` has two readers, the render's `DrawSky`
  and the audio's `Hear`). `lintTarget` declares `SetHandling`, `SetClock`, `SetWeather`,
  `SetTrains` and `SetPlayer` host events (`hostEvents`), since only the host sends them; undeclared
  they would be `event-never-written`. It also fails if a module the sim loads is not covered by the
  oxlint simulation override.
- `knip --exports` (`knip.jsonc`): fails on an export, type or enum member that no other module
  imports, starting from the entry points the config lists (the two pages, `src/lint.ts`, every
  test tier and each script run with `node`). Such an export is deleted, or loses its `export` when
  its own module uses it; a new script run with `node` joins the entry list, or the exports only it
  imports read as unused.

## Hooks

Git hooks come from `lefthook.yml`; `pnpm install` installs them (lefthook's own install script,
allowed in `pnpm.onlyBuiltDependencies`). Before a commit, `oxfmt` rewrites the staged files and
stages the result, with any unstaged edits to them held aside, then `oxlint` checks them. Before a
push, `pnpm format:check`, `pnpm typecheck` and `pnpm lint` run in parallel; the tests are left to
CI. `git commit --no-verify` skips the hooks, never CI.

Agents get one Claude Code hook, from `.claude/settings.json`: before every Bash or Monitor call
it runs `.claude/hooks/no-poll.ts`, which refuses a foreground polling loop (an `until` or `while`
loop round a `sleep` or on one, `while sleep 10; do …`, or a `for` loop round a `sleep` of 5 s or
more) with exit code 2 and a message telling the agent to start the build with
`run_in_background` or wait on a condition with the Monitor tool. The hook's matcher is
`Bash|Monitor`, and it passes every Monitor call: with `Bash` alone, Claude Code would run it on
each Monitor call as a Bash call, a foreground loop to the hook, and refuse the wait its message
asks for. Such loops held each session blocked until the build ended, up to the Bash tool's
10-minute cap per call, about 19 h over the parts #19–#26; the same loop with `run_in_background`
passes, as does a short `sleep` outside a loop (`sleep 2 && curl …`). It reads the command's text
less what no shell runs: a heredoc's lines (a script written with `cat > x.sh <<'EOF'`, a commit
message through `git commit -F - <<EOF`) and every quoted span (`grep -E "(until|while)"`) are
text, but a shell's own script still counts, the span after `bash -c` or `sh -c` and the heredoc
fed to `bash`, `sh` or `zsh`. `pnpm test` runs its tests (`.claude/hooks/__tests__/`), one of them
the hook itself fed a call's JSON on stdin, as Claude Code runs it, and `pnpm typecheck` and
`pnpm lint` cover it.

## The headless test kit

`src/sim/testing.ts` is the headless test kit:
`start(timeline, staging, { alone, carless, trains, input, seed })` makes a runtime of the game's `seed` (1 by
default) with scripted keys (or `input`, any other source of the controls) and collects every
`Impact`, `Honk`, `AirBrake`, `Cry`, `Lightning`, `Explosion` and `Whistle` emitted (`heard`); it has no train
unless `trains` (it ticks `noTrains`, from `src/sim/rail/testing.ts`, before setup: every line's
service off, so setup stands no train and no test meets one it did not ask for; the direct
`makeRuntime` tests by the line tick it too); with `alone`, whatever `Populate` brings is despawned
the step it comes, so a staged scene plays out undisturbed, and with `carless` its vehicles alone,
for a scene of who walks, which then takes a third of the time. `stage` clears the map (vehicles,
trains, people and animals) and places exactly the cars, trains, pedestrians, animals, bodies lying
dead, parked cars burnt out on their spots (`wrecks`) and parties with their followers a test needs
(`battistiTraffic(color, at?, speed?)` a traffic car on Via Cesare Battisti), `wear` sets every
vehicle's damage, `drown` drowns every vehicle's engine, `burning` makes a wreck that blows up at a given step, `World` inspects everything
as plain data (each person's look, mood, route, leader, `Down`, `Dead` and `Witness`, each animal,
the handling, the damage, the clock, the weather and the world's random stream, `rng`, the parked
cars' `Parking`, and through `TrainWorld` the trains, whether stolen, `Railway`, `LevelCrossings`
and `RailRng`), `LOOK` is a test person, `facing` places things in front of a house wall on Via
Cesare Battisti, and `drive` steps one vehicle with `advance` alone (test ground, no walls) under a
given handling, its engine worn as given, on ground as wet and snowy as its `weather` (dry when
omitted); after `stage` a game started with `trains` runs only the cast's trains until a
`SetTrains`, since setup's first trains are gone and no line has another due.
`src/sim/testing-controls.ts` plays the controls: a `Timeline` of keys (an arrow both walks and works
a pedal or the wheel, as on the keyboard), `press`, `scripted(keys, { gamepad, touch })` (every
device's timeline merged) and `liveKeys()` (keys held, let go and tapped as a test goes), the last two
for `start`'s `input`.
`src/sim/rail/testing.ts` adds `placeTrains` (replace every train), `railStep` (the railway's
systems alone, in `update`'s order), `groundTo` (wet or snowy ground everywhere), `setCrossing(box,
state)` (a box's cycle), `aiTrain(s, dir, v?, until?)` (an AI train on Monzone's line, running or
dwelling), `crossedBy(box, line)` (where a box crosses a line), `wayInto(box, approach)` (the tabled
traffic step farthest back into a box and the one leading into it), `aboard` (the player seated in
the first train's active cab), `atDoor(s, facing, end, side)` (where someone stands to board at a
cab door), `passengerAt(look, s, off, mood?, until?, leaving?)` (a
passenger on Monzone's platform) and the
fixtures `MONZONE` (the station nearest the start) and `RIOLO` (its level crossing), and the spots
`atGrade()` (the first stretch past the platforms level with the rail, clear of bridges and tunnels), `railBridge()` (the line's highest bridge), `lowBridge()` (its longest over a stream, the ground
beside on the rail's level), `tunnelMouth()` (3 m inside a portal whose cutting is on the rail's
level), `underRoad()` (at grade under the road bridge by Equi Terme), `overRoad()` (at grade over a
road tunnel, the pedestrian underpass at Equi Terme), `besideWall()` (the first two stretches at
grade with a wall 3.3–5 m off the centreline), `acrossWall()` (the first metre at grade crossing a
drive wall on the track's level, a cutting's slope), `downToBox()` (a way on foot down a road onto a
level crossing, along the box's road line the global file keeps, `MAP.derived.crossings`) and
`underpassWays()` (every way on foot along a road into a road tunnel under the line, to under the
track, among the roads of the tiles Monzone's line crosses, in the whole map's order, and at each
tunnel mouth those of the mouth's tile), found by geometry the first time a test asks for one: each
searches the line, and most of the 55 test files that load the kit (37 of `pnpm test`'s 204) read
none; found as the kit loaded, they cost each of those processes about 75 ms. `src/sim/scene.ts`
holds the
reaction tests' scenes on Via Cesare Battisti and a `start` on a seed of the test's choosing, so a
rule that rolls dice is checked over several rolls.

## CI

`.github/workflows/ci.yml` runs every gate of `pnpm check` on each pull request, as jobs side by
side, and deploys `main` to GitHub Pages once they pass. A pull request merges minutes after CI
turns green, so CI's wall time is what it waits on; `pnpm ci-times` measures it, and every deploy
against its check ([docs/specs/faster-merges.md](../specs/faster-merges.md)).

- `plan` (`src/tools/ci-plan.ts`): the tree the run checks out; `markdown`, a pull request that
  changes only Markdown or files under `docs/`; for each map, the run before that holds it, or its
  cut, under its key ([map.md](../map/raw-inputs.md#ci)); on `main`, `promoted`, the merged
  pull request's newest run that tested this very tree; and the passes the newest runs of this
  repository kept, handed to every job that runs tests as one artifact.
- `format and types` (`pnpm format:check`, `pnpm typecheck`), from the start.
- `raw inputs`: `data/raw`, fetched once for the run, and on `main` its cache.
- `build <region>` and `rebuild <region>`, a job each for each map no run holds: the x64 and arm64
  builds, side by side, and `keep <region>`, which fails when the two differ and else keeps the map
  and its cut for every later run and checkout.
- `lint and tests` (`pnpm lint`, `pnpm test`) and `slow tests 1/5` to `5/5`, once the maps are in,
  each running the files left after the kept passes: the slow ones, `*.map-test.ts` and
  `*.long-test.ts`, are split between the
  runners by the time each took when it last passed, the longest first (`split` in `test-memo.ts`).
  A shard waits for its slowest file, so a map check that takes over 150 s alone is cut into slices
  (CODING_STANDARDS.md). The `passes` job then keeps the run's passes, whatever failed beside them,
  so the push that fixes a test runs that test. A Markdown-only pull request skips the slow tests,
  which read no Markdown, and keeps lint and `pnpm test`, which checks every Markdown link and anchor
  (`markdown-links.test.ts`) and the docs' layout (`docs.test.ts`), and reads CREDITS.md
  (`pin-raw.test.ts`).
- `check`, the job the ruleset requires: it fails when a job before it failed or was cancelled, or
  when a job the change needs was skipped. On a pull request it uploads an artifact named
  `tested-<tree>`.
- `pages` and `deploy`, on `main` after `check`: `pages` runs `pnpm build --base=./` with the maps
  the plan names and uploads the site, and `deploy` publishes it on GitHub Pages from a job of
  its own (on 2026-12-10, deploy-pages in the uploading job listed no artifact half a second after
  the upload). When
  `plan` found the merged pull request's run for this tree, `main` skips the
  builds and the tests, and the deploy goes out minutes after the merge with the
  maps that run tested. The squash merge and
  the ruleset's "up to date" rule give `main` the tree the run tested; a push that bypassed them
  finds no such run, and `main` runs every job first. Before this (to 2026-12-10), Pages deployed
  on every push without waiting for CI, and built or restored the maps on its own.

Two more workflows sit beside it. `mirror-raw.yml` runs when a push to `main` changes
`data/raw.lock.json` (or by hand) and copies the raw inputs a fork holds into this repository's
release ([map.md](../map/raw-inputs.md)). `pullfrog.yml` is a hand-dispatched agent run that no
check depends on.
