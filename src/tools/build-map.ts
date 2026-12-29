// Builds the maps from data/raw. Run: node src/tools/build-map.ts [--region <key>]… [--force], from
// any directory (pnpm map: Lunigiana's; pnpm maps, --all: every map of `MAPS`, side by side). It brings
// data/raw to its lock first (fetch-raw.ts), then puts each region's map where the game reads it,
// src/sim/map/<file>.bin and its tiles in src/sim/map/<file>/, or a test region's in test-maps/.
//
// A map this checkout already holds, or any checkout of the machine has built from the same inputs
// (store.ts, under the map's key: map-key.ts), or CI has (`downloadMap`), is not built again;
// --force builds one all the same. A build is stages, each a process of its own: the cut
// (build-cut.ts: the sources, the terrain and the world, cut into tiles), kept in the store under a
// key of its own; the baked tables, by several workers at once (bake-pool.ts), beside the overview
// (paint-overview.ts); and the files (finish-map.ts). So a change to the code of one table bakes that
// table again on the cut the store holds.
//
// The output is deterministic: gunzipped, the same bytes on every machine, arm64 and x64 alike, and
// the same build hash; gzipped, the same files with the same Node build (another zlib or OS writes
// other compressed bytes). The build's trigonometry is Ritmo's `Ops`, as V8's `Math` rounds
// differently on arm64 and x64 (docs/map.md).
import { spawn } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { parseArgs } from "node:util"
import { serialize } from "node:v8"

import { bakeCut } from "./bake-pool.ts"
import { downloadMap } from "./ci-map.ts"
import { bringRaw, holdsRaw } from "./fetch-raw.ts"
import { mapKeys, type MapKeys, MAPS } from "./map-key.ts"
import { readStamp, stampNow, stampOrWhy, writeStamp } from "./map-stamp.ts"
import { type Program, programPath, WORKERS } from "./programs.ts"
import { mapDir, regionFromArgs } from "./region.ts"
import { madeEntry, replaceWith, storeDir, storedEntry } from "./store.ts"

const ROOT = join(import.meta.dirname, "../..")

/**
 * Node's flags for a stage. The JS heap grows by a fifth of what a full collection leaves before
 * the next one, not by V8's own factor (up to fourfold): the garbage of a stage's short-lived
 * indexes and fields took the heap, and the resident set with it, 0.6-0.9 GB past what was live
 * (docs/map.md, "The build's memory"). `--max-semi-space-size=16` holds V8's young generation, 134 MB
 * resident at its default, and `MallocLargeCache=0`, which every process it starts inherits, for macOS, its allocator's cache of the
 * last 64 or so freed blocks of a megabyte or more: 0.5 GB of the peak.
 */
const FLAGS = ["--heap-growing-percent=20", "--max-semi-space-size=16"]
process.env["MallocLargeCache"] = "0"

/** Runs the stage `program` with `args` to its end, each line it prints passed to `log`; rejects when it fails. */
const stage = (
  program: Program,
  args: ReadonlyArray<string>,
  log: (line: string) => void,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...FLAGS, programPath(program), ...args], {
      env: { ...process.env, UV_THREADPOOL_SIZE: String(WORKERS) },
      stdio: ["ignore", "pipe", "inherit"],
    })
    createInterface({ input: child.stdout }).on("line", log)
    child.on("error", reject)
    child.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`${program} ended with ${code}`)),
    )
  })

/** Builds region `region`'s map, whose keys are `keys`, into the empty directory `dir`: its files, and the build's output in `build.log`. */
const build = async (
  region: string,
  keys: MapKeys,
  dir: string,
  force: boolean,
  print: (line: string) => void,
): Promise<void> => {
  const { file } = regionFromArgs(["--region", region]),
    tiles = join(dir, file),
    start = stampNow(ROOT),
    t0 = performance.now()
  const log = (line: string) => {
    print(line)
    appendFileSync(join(dir, "build.log"), `${line}\n`)
  }
  const lap = (label: string) =>
    log(`${label.padEnd(10)} ${((performance.now() - t0) / 1000).toFixed(2).padStart(6)} s`)
  /** Fails when a map input changed since the keys were worked out: what was built meanwhile, reading them as it ran, is under no key. */
  const checkInputs = async (kind: keyof MapKeys) => {
    if (!holdsRaw() || (await mapKeys([region]))[region]![kind] !== keys[kind])
      throw new Error("a map input changed while the build ran: run it again")
  }
  const makeCut = async (into: string) => {
    await stage("build-cut.ts", ["--region", region, "--out", into], log)
    await checkInputs("cut")
  }
  const held = force ? undefined : storedEntry("cuts", keys.cut)
  if (held !== undefined) log(`cut        from the store (${held})`)
  const cut = held ?? (await madeEntry("cuts", keys.cut, makeCut, force))
  lap("cut done")
  mkdirSync(tiles, { recursive: true })
  const bakes = join(dir, "bakes.v8")
  await Promise.all([
    bakeCut(cut, file, region, WORKERS, FLAGS, force).then((baked) => {
      writeFileSync(bakes, serialize(baked))
      lap("bake")
    }),
    stage(
      "paint-overview.ts",
      ["--region", region, "--cut", cut, "--out", join(tiles, "overview.png")],
      log,
    ),
  ])
  let hash: string | undefined
  await stage(
    "finish-map.ts",
    ["--region", region, "--cut", cut, "--bakes", bakes, "--out", dir],
    (line) => {
      hash ??= /^hash ([\da-f]+)$/.exec(line)?.[1]
      log(line)
    },
  )
  lap("write")
  if (hash === undefined) throw new Error("finish-map.ts printed no build hash")
  rmSync(bakes)
  await checkInputs("map")
  writeStamp(tiles, { ...start, key: keys.map, hash })
}

/** Puts region `region`'s map, whose keys are `keys`, in this checkout; says where it came from. */
const provide = async (
  region: string,
  keys: MapKeys,
  force: boolean,
  print: (line: string) => void,
): Promise<string> => {
  const { file, test } = regionFromArgs(["--region", region]),
    home = join(ROOT, mapDir({ test })),
    bin = join(home, `${file}.bin`),
    tiles = join(home, file)
  const own = stampOrWhy(tiles)
  if (!force && existsSync(bin) && own !== undefined && "key" in own && own.key === keys.map)
    return "up to date"
  const held = force ? undefined : storedEntry("maps", keys.map)
  let from = held === undefined ? "built" : "from the store"
  const entry =
    held ??
    (await madeEntry(
      "maps",
      keys.map,
      async (dir) => {
        if (!force && downloadMap(file, keys.map, dir)) from = "downloaded from CI"
        else await build(region, keys, dir, force, print)
      },
      force,
    ))
  mkdirSync(home, { recursive: true })
  replaceWith([
    [join(entry, `${file}.bin`), bin],
    [join(entry, file), tiles],
  ])
  return `${from}, build hash ${readStamp(tiles)!.hash}${storeDir() === undefined ? "" : ` (${entry})`}`
}

const { values } = parseArgs({
  options: {
    region: { type: "string", multiple: true },
    all: { type: "boolean" },
    force: { type: "boolean" },
  },
})
const regions = values.all === true ? MAPS : (values.region ?? ["lunigiana"]),
  force = values.force === true
await bringRaw()
const keys = await mapKeys(regions)
const done = await Promise.allSettled(
  regions.map(async (region) => {
    const print = (line: string) => console.log(regions.length > 1 ? `${region} | ${line}` : line)
    print(await provide(region, keys[region]!, force, print))
  }),
)
for (const [k, end] of done.entries())
  if (end.status === "rejected") {
    console.error(`${regions[k]}: ${end.reason instanceof Error ? end.reason.message : end.reason}`)
    process.exitCode = 1
  }
