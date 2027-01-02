# Checks: long tests

- every `*.long-test.ts` in `src` (`pnpm test:long`; [how its passes are
  kept](checks-map-tests.md#the-passes-kept)): the long checks, each a test that takes about 0.4 s
  or more alone, so `pnpm test` stays near 10 s. Each file sits beside the quick tests of its module
  and holds the long ones of those the other Checks pages name:
  `src/sim/__tests__/index.long-test.ts` the `determinism` and `saves` replays and the 30 s traffic
  runs; `animals`, `population`, `people`, `parked` and `reactions` the minute-long village, farm
  and rural-road stands, the chats, the fill round a moving player, the drive across the map and the
  jump back to the start, and the quiet Gragnola; `aftermath`, `explosions`, `sky` and `water` the
  small-talk watch, the player dying in a wreck, the weather seed after a storm and the spate
  replay; `guns` the replays with and without 100 shots and with and without guns; `seams` and
  `parked-far`, whole; the `trains`, `trains-driving`, `trains-strikes`, `trains-traffic` and
  `trains-world` ones the railway's `Determinism.check`s and saves, its own stream, the whole line
  on dry and wet rail, the drive to the next station, the creeping shoves, the queues at Via Riolo
  and the world with a train far off; `src/sim/rail/__tests__/service.long-test.ts` the two lines'
  first 15 minutes; `src/sim/map/__tests__/tiles.long-test.ts` the walls' order whatever tiles are
  in memory; `src/sim/sky/__tests__/calibration.long-test.ts` (whole) and `plan.long-test.ts` the
  30- and 300-year statistics; `src/render/__tests__/world.long-test.ts` and
  `chunk-tiles.long-test.ts` the streaming and partial-tile builds, `shadow-box.long-test.ts` the
  shadow box through whole turns, Q and E, the follow spring's half turn and a zoom change on a
  slope at Cortila, Monzone and the SR445 viaduct; `crash-debris.long-test.ts` two minutes of
  traffic round Monzone station (seed 3) throwing no debris;
  `src/audio/synth/crash/__tests__/crash.long-test.ts` every check over the twenty-seed matrix,
  `thunder.long-test.ts` and `explosion.long-test.ts` theirs;
  `src/audio/speech/__tests__/render.long-test.ts` and `lines.long-test.ts` every line rendered and
  200,000 gibberish words; `src/tools/__tests__/net.long-test.ts` the real 2 s retries,
  `test-memo.long-test.ts` the tests' runner whole and `pin-raw.long-test.ts` the 1,001-file upload.
  The fixtures a file and its long tests share live in one helper module in the same `__tests__`
  folder (`railway.ts` for the trains, `joyride.ts`, `farms.ts`, `spots.ts`, `parking.ts`,
  `crossing-traffic.ts`, `killings.ts`, `lucido.ts`, `flows.ts`, `viaduct.ts`, `battisti-lane.ts`,
  `two-lines.ts`, `plans.ts`, `cases.ts`, `thunders.ts`, `speakers.ts`, `pin-fakes.ts`,
  `shadow-turns.ts`, `tile-kit.ts`). `two-lines.ts` stages its map as it loads, so it is imported
  first and its files run in a process of their own, as every test file does.

  `pnpm test`, `test:long` and `test:map` set `NODE_COMPILE_CACHE` to
  `node_modules/.cache/node-compile`, where Node keeps each module's compiled code: a test process
  that loads the whole sim (`src/sim/index.ts`, as 59 of `pnpm test`'s 204 files do; 184 load the
  map) then takes 0.39 s of CPU, not 0.53 (8 runs each, 2026-11-01).
