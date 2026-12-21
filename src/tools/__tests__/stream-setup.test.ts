import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { readStamp, type Stamp, writeStamp } from "../map-stamp.ts"
import { copyMaps, fillRaw, siblings } from "../stream-setup.ts"
import { commit, mapRepo, tempDir, write } from "./git-repo.ts"

const built = (stamp: Stamp | undefined, root = tempDir("from-")): string => {
  for (const [dir, file] of [
    ["src/sim/map", "monzone"],
    ["test-maps", "lunigiana-l"],
  ] as const) {
    mkdirSync(join(root, dir, file), { recursive: true })
    write(root, {
      [`${dir}/${file}.bin`]: `global ${stamp?.hash}`,
      [`${dir}/${file}/0_0.bin`]: `tile ${stamp?.hash}`,
      [`${dir}/${file}/overview.png`]: "png",
    })
    if (stamp !== undefined) writeStamp(join(root, dir, file), stamp)
  }
  return root
}

const clean = (head: string, hash = "h1"): Stamp => ({ head, dirty: false, hash })

test("data/raw is cloned from the source checkout into a target without one, as files of its own", () => {
  const from = tempDir("from-"),
    to = tempDir("to-")
  write(from, { "data/raw/osm/lucido.osm.gz": "osm", "data/raw/rt/dtm/0_0.bin": "dtm" })
  assert.equal(fillRaw(from, to), `data/raw: cloned from ${from}`)
  assert.ok(lstatSync(join(to, "data/raw")).isDirectory(), "a directory, not a symlink")
  assert.equal(readFileSync(join(to, "data/raw/rt/dtm/0_0.bin"), "utf8"), "dtm")
  writeFileSync(join(to, "data/raw/rt/dtm/0_0.bin"), "edited")
  assert.equal(readFileSync(join(from, "data/raw/rt/dtm/0_0.bin"), "utf8"), "dtm")
})

test("a target's own data/raw, or no source, is left to fetch-raw", () => {
  const from = tempDir("from-"),
    to = tempDir("to-")
  write(from, { "data/raw/osm/lucido.osm.gz": "osm" })
  write(to, { "data/raw/osm/cisa.osm.gz": "cisa" })
  assert.equal(fillRaw(from, to), "data/raw: kept; pnpm fetch-raw brings it to the lock")
  assert.ok(!existsSync(join(to, "data/raw/osm/lucido.osm.gz")))
  assert.equal(fillRaw(undefined, tempDir("to-")), "data/raw: none; pnpm fetch-raw downloads it")
})

test("maps built from a commit whose map inputs match the target's HEAD are copied, stamp and all", () => {
  const { root: to, first } = mapRepo()
  write(to, { "README.md": "another map" })
  commit(to, "outside the map inputs")
  const from = built(clean(first))
  assert.deepEqual(copyMaps(from, [], to), [
    `src/sim/map/monzone: copied from ${from} (built from ${first.slice(0, 12)})`,
    `test-maps/lunigiana-l: copied from ${from} (built from ${first.slice(0, 12)})`,
  ])
  for (const path of [
    "src/sim/map/monzone.bin",
    "src/sim/map/monzone/0_0.bin",
    "test-maps/lunigiana-l/overview.png",
  ])
    assert.equal(readFileSync(join(to, path), "utf8"), readFileSync(join(from, path), "utf8"), path)
  assert.deepEqual(readStamp(join(to, "src/sim/map/monzone")), clean(first))
  writeFileSync(join(to, "src/sim/map/monzone/0_0.bin"), "edited")
  assert.equal(readFileSync(join(from, "src/sim/map/monzone/0_0.bin"), "utf8"), "tile h1")
})

test("a second run changes nothing", () => {
  const { root: to, first } = mapRepo()
  const from = built(clean(first))
  copyMaps(from, [], to)
  const copied = statSync(join(to, "src/sim/map/monzone/0_0.bin")).mtimeMs
  assert.deepEqual(copyMaps(from, [], to), [
    `src/sim/map/monzone: up to date (built from ${first.slice(0, 12)})`,
    `test-maps/lunigiana-l: up to date (built from ${first.slice(0, 12)})`,
  ])
  assert.equal(statSync(join(to, "src/sim/map/monzone/0_0.bin")).mtimeMs, copied)
})

test("a target map older than its HEAD's inputs is replaced whole", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2" })
  const head = commit(to, "the map inputs")
  built(clean(first, "h0"), to)
  write(to, { "src/sim/map/monzone/9_9.bin": "a tile the newer build drops" })
  const from = built(clean(head, "h1"))
  assert.equal(
    copyMaps(from, [], to)[0],
    `src/sim/map/monzone: copied from ${from} (built from ${head.slice(0, 12)})`,
  )
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h1")
  assert.ok(!existsSync(join(to, "src/sim/map/monzone/9_9.bin")))
})

test("maps that may not be the target HEAD's are left, each line saying why a rebuild is needed", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2", "data/parts/cisa.json": "{}" })
  const head = commit(to, "the map inputs")
  const cases: ReadonlyArray<readonly [Stamp | undefined, string]> = [
    [undefined, "rebuild needed: {from} has no map stamp for it"],
    [
      { ...clean(head), dirty: true },
      `rebuild needed: built from ${head.slice(0, 12)} with map inputs that differ from its commit's`,
    ],
    [
      clean(first),
      `rebuild needed: its map inputs changed since ${first.slice(0, 12)}: data/parts/cisa.json, src/tools/terrain.ts`,
    ],
    [
      clean("f".repeat(40)),
      "rebuild needed: built from ffffffffffff, a commit this checkout does not have",
    ],
  ]
  for (const [stamp, reason] of cases) {
    const from = built(stamp)
    assert.equal(
      copyMaps(from, [], to)[0],
      `src/sim/map/monzone: ${reason.replace("{from}", from)}`,
      JSON.stringify(stamp),
    )
    assert.ok(!existsSync(join(to, "src/sim/map/monzone.bin")), JSON.stringify(stamp))
  }
})

test("a map stamp either checkout cannot read leaves that map to a rebuild, and the rest go on", () => {
  const { root: to, first } = mapRepo()
  const from = built(clean(first))
  writeFileSync(join(from, "test-maps/lunigiana-l/stamp.json"), "{ not json")
  const [monzone, lunigiana = ""] = copyMaps(from, [], to)
  assert.equal(
    monzone,
    `src/sim/map/monzone: copied from ${from} (built from ${first.slice(0, 12)})`,
  )
  assert.ok(
    lunigiana.startsWith(
      `test-maps/lunigiana-l: rebuild needed: ${from} has an unreadable map stamp for it (`,
    ),
    lunigiana,
  )
  assert.ok(!existsSync(join(to, "test-maps/lunigiana-l.bin")))
  writeFileSync(join(to, "src/sim/map/monzone.bin"), "its own")
  writeFileSync(join(to, "src/sim/map/monzone/stamp.json"), "{}")
  const [own = ""] = copyMaps(from, [], to)
  assert.ok(
    own.startsWith(
      "src/sim/map/monzone: rebuild needed: its own map, whose map stamp is unreadable (",
    ),
    own,
  )
  assert.ok(own.endsWith("), is left as it is"), own)
  assert.equal(readFileSync(join(to, "src/sim/map/monzone.bin"), "utf8"), "its own")
})

test("a worktree with uncommitted changes to its map inputs keeps its maps and needs a rebuild", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2" })
  built(clean(first, "h0"), to)
  const from = built(clean(first))
  assert.deepEqual(copyMaps(from, [], to), [
    "src/sim/map/monzone: rebuild needed: the worktree's map inputs differ from its HEAD's, so its map is left as it is",
    "test-maps/lunigiana-l: rebuild needed: the worktree's map inputs differ from its HEAD's, so its map is left as it is",
  ])
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h0")
})

test("a second run keeps the worktree's own build from changed map inputs", () => {
  const { root: to, first } = mapRepo()
  built({ ...clean(first, "h0"), dirty: true }, to)
  const from = built(clean(first))
  assert.equal(
    copyMaps(from, [], to)[0],
    `src/sim/map/monzone: rebuild needed: its own map, built from ${first.slice(0, 12)} with map inputs that differ from its commit's, is left as it is`,
  )
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h0")
  assert.equal(readFileSync(join(to, "src/sim/map/monzone.bin"), "utf8"), "global h0")
})

test("each map pnpm maps builds comes from the first checkout whose map fits the target's HEAD", () => {
  const { root: to, first } = mapRepo()
  write(to, {
    "src/tools/terrain.ts": "export const CELL = 2",
    "package.json": JSON.stringify({
      scripts: {
        maps: "node src/tools/build-map.ts && node src/tools/build-map.ts --region cesena",
      },
    }),
  })
  const head = commit(to, "the map inputs")
  const stale = built(clean(first, "h0")),
    fresh = built(clean(head, "h1"))
  // a map pnpm maps no longer builds, in a sibling, is none of the target's business
  write(fresh, { "test-maps/magra-coast.bin": "retired" })
  assert.deepEqual(copyMaps(undefined, [stale, built(undefined), fresh], to), [
    "src/sim/map/cesena: rebuild needed: no checkout has built it",
    `src/sim/map/monzone: copied from ${fresh} (built from ${head.slice(0, 12)})`,
  ])
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h1")
  assert.ok(!existsSync(join(to, "test-maps/magra-coast.bin")))
})

test("a region pnpm maps builds that this checkout does not know needs a rebuild, and the other maps are copied", () => {
  const { root: to } = mapRepo()
  write(to, {
    "package.json": JSON.stringify({
      scripts: {
        maps: "node src/tools/build-map.ts --region lunigiana-l && node src/tools/build-map.ts --region podenzana",
      },
    }),
  })
  const head = commit(to, "a region newer than this checkout")
  const from = built(clean(head))
  assert.deepEqual(copyMaps(undefined, [from], to), [
    `test-maps/lunigiana-l: copied from ${from} (built from ${head.slice(0, 12)})`,
    "--region podenzana: rebuild needed: this checkout's stream-setup does not know that region",
  ])
})

test("with no checkout's map fitting, the line gives the first one's reason", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2" })
  commit(to, "the map inputs")
  assert.equal(
    copyMaps(built(clean(first, "h0")), [built(clean(first, "h2"))], to)[0],
    `src/sim/map/monzone: rebuild needed: its map inputs changed since ${first.slice(0, 12)}: src/tools/terrain.ts (and none fits in 1 other checkout)`,
  )
})

test("a copy that fails partway is dropped, and the next checkout's map is copied", () => {
  const { root: to, first } = mapRepo()
  const from = built(clean(first)),
    next = built(clean(first))
  const tile = join(from, "src/sim/map/monzone/0_0.bin")
  chmodSync(tile, 0o000)
  try {
    const [alone = ""] = copyMaps(from, [], to)
    assert.ok(
      alone.startsWith(`src/sim/map/monzone: rebuild needed: copying ${from}'s map failed (`),
      alone,
    )
    for (const path of ["src/sim/map/monzone.bin", "src/sim/map/monzone"])
      assert.ok(!existsSync(join(to, path)), path)
    assert.equal(
      copyMaps(from, [next], to)[0],
      `src/sim/map/monzone: copied from ${next} (built from ${first.slice(0, 12)})`,
    )
    assert.equal(readFileSync(join(to, "src/sim/map/monzone/0_0.bin"), "utf8"), "tile h1")
  } finally {
    chmodSync(tile, 0o644)
  }
})

test("the maps the repository's own pnpm maps builds are each listed; a script that runs no build throws", () => {
  const { root: to } = mapRepo()
  write(to, {
    "package.json": readFileSync(join(import.meta.dirname, "../../../package.json"), "utf8"),
  })
  assert.deepEqual(
    copyMaps(undefined, [], to).map((line) => line.slice(0, line.indexOf(":"))),
    ["src/sim/map/cesena", "src/sim/map/monzone", "test-maps/lunigiana-l"],
  )
  write(to, {
    "package.json": JSON.stringify({ scripts: { maps: "pnpm map && pnpm map --region cesena" } }),
  })
  assert.throws(() => copyMaps(undefined, [], to), /runs no src\/tools\/build-map\.ts/)
})

test("a worktree's siblings are the repository's other worktrees, its main checkout included", () => {
  const { root } = mapRepo()
  const second = join(tempDir("worktrees-"), "second")
  execFileSync("git", ["worktree", "add", "--quiet", "--detach", second], { cwd: root })
  assert.deepEqual(siblings(root), [realpathSync(second)])
  assert.deepEqual(siblings(second), [realpathSync(root)])
})
