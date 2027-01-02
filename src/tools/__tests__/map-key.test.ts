import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"

import { bakeKeys } from "../bake-pool.ts"
import { importClosure, mapInputs, mapKeys, MAPS } from "../map-key.ts"
import { BAKE_CARRIERS, PROGRAMS } from "../programs.ts"
import { regionFromArgs } from "../region.ts"

const dirs: Array<string> = []
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** A raw lock's text holding `files`: each path's SHA-256, a digit repeated, and its source. */
const lock = (files: Record<string, readonly [digit: string, source: string]>): string =>
  JSON.stringify({
    segments: Object.values(files).map(([, source]) => source),
    sources: Object.keys(files).map((_, k) => [k]),
    tags: [],
    files: Object.fromEntries(
      Object.entries(files).map(([path, [digit]], k) => [
        path,
        [Buffer.from(digit.repeat(64), "hex").toString("base64url"), 1, k],
      ]),
    ),
  })

/** A repository holding `files` (path → text), with the inputs every key reads. */
const repo = (files: Record<string, string>): string => {
  const root = mkdtempSync(join(tmpdir(), "map-key-"))
  dirs.push(root)
  const all = {
    "data/raw.lock.json": lock({}),
    ...Object.fromEntries(
      [...Object.values(PROGRAMS).flat(), ...BAKE_CARRIERS].map((name) => [
        `src/tools/${name}`,
        `console.log("${name}")`,
      ]),
    ),
    ...files,
  }
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(join(root, path, ".."), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  return root
}

test("the build's closure reaches the sim and render code its bakes import, and no host", () => {
  const inputs = mapInputs()
  for (const path of [
    "data/raw.lock.json",
    "data/parts/lucido.json",
    "src/tools/build-cut.ts",
    "src/tools/bakes/lanes.ts", // await import("./bakes/lanes.ts")
    "src/tools/overview.ts",
    "src/sim/map/kinds.ts",
    "src/sim/lanes.ts",
    "src/sim/map/tiles.ts", // await import("../sim/map/tiles.ts")
  ])
    assert.ok(inputs.includes(path), path)
  assert.ok(!inputs.some((path) => /^src\/(?:hud|audio)\/|^src\/main\.ts$/.test(path)), "a host")
})

// Regression: the lamps' and the mouths' bakes reached the ECS state, the people's lines and the sky's shaders through a few
// imports, so 19 of main's last 100 commits rebuilt every map, twice in CI, for the same bytes.
test("no program of the build reads the game's state or what draws it, so a change to either rebuilds no map", () => {
  const root = join(import.meta.dirname, "../../.."),
    host =
      /^(?:import|export)\s+(?!type\b)[^"']*["'](?:three(?:\/[^"']+)?|@typeonce\/ritmo(?!-math)[^"']*)["']/m
  assert.deepEqual(
    mapInputs().filter(
      (path) =>
        path === "src/render/palette.ts" ||
        (path.endsWith(".ts") && host.test(readFileSync(join(root, path), "utf8"))),
    ),
    [],
    "keep what a bake places apart from what draws it, as render/sky/lamp-places is from render/sky/lamps",
  )
})

/**
 * The Math functions V8 rounds differently on arm64 and x64 (Ritmo's `use-ops-for-math` list, less
 * `hypot`: V8 computes it from + − × ÷ and `sqrt` alone, so both give the same bits), and any `**`
 * but squaring. The build uses `Ops` from `@typeonce/ritmo-math` for them (docs/map.md).
 */
const ARCH_MATH =
  /\bMath\.(?:a?sinh?|a?cosh?|a?tanh?|atan2|exp|expm1|log|log2|log10|log1p|cbrt|pow)\b/
const POWER = /\*\*=?(?!\s*2(?![\w.]))/

/** `path:line: code` for each line of `text` (comments dropped) that uses `ARCH_MATH` or `POWER`. */
const archMath = (path: string, text: string): Array<string> =>
  text
    .replaceAll(/\/\*[\s\S]*?\*\//g, (comment) => comment.replaceAll(/[^\n]/g, ""))
    .replaceAll(/\/\/.*$/gm, "")
    .split("\n")
    .flatMap((code, i) =>
      ARCH_MATH.test(code) || POWER.test(code) ? [`${path}:${i + 1}: ${code.trim()}`] : [],
    )

test("archMath finds the calls that round differently on arm64 and x64, outside comments", () => {
  const text = `const a = Math.sin(x) + Math.atan2(y, x)
const b = x ** 2 + Math.hypot(x, y) + Math.sqrt(x)
const d = y ** 2.5
// Math.cos(x) in a comment
/* Math.exp(x)
   Math.log(x) */ z **= 3
const c = Ops.sin(x) + 2 ** 31 + x ** 20`
  assert.deepEqual(archMath("f.ts", text), [
    "f.ts:1: const a = Math.sin(x) + Math.atan2(y, x)",
    "f.ts:3: const d = y ** 2.5",
    "f.ts:6: z **= 3",
    "f.ts:7: const c = Ops.sin(x) + 2 ** 31 + x ** 20",
  ])
})

test("the build calls no Math function that rounds differently on arm64 and x64", () => {
  const root = join(import.meta.dirname, "../../..")
  assert.deepEqual(
    mapInputs()
      .filter((path) => path.endsWith(".ts"))
      .flatMap((path) => archMath(path, readFileSync(join(root, path), "utf8"))),
    [],
  )
})

test("the build starts no program or worker but those the maps' key covers", () => {
  const root = join(import.meta.dirname, "../../.."),
    starts = /(?<!\.)\b(?:spawn|spawnSync|fork|exec|execSync|execFile)\(|\bnew Worker\(/
  assert.deepEqual(
    [...mapInputs(), "src/tools/build-map.ts", "src/tools/bake-pool.ts"].filter(
      (path) =>
        path.endsWith(".ts") &&
        starts.test(readFileSync(join(root, path), "utf8")) &&
        !readFileSync(join(root, path), "utf8").includes("programPath("),
    ),
    [],
    "name it in PROGRAMS (src/tools/programs.ts) and start it by programPath",
  )
})

test("importClosure follows every import form that brings code in, and nothing else", () => {
  const root = repo({
    "src/tools/build-map.ts": `import { a } from "./a.ts"
import "./side.ts"
export * from "../sim/re.ts"
import { type I } from "./inline.ts"
import type { T } from "./types.ts"
export type {
  U,
} from "./types.ts"
const { lazy } = await import("./lazy.ts")
const url = new URL("../sim/map/monzone.bin", import.meta.url)
import { readFileSync } from "node:fs"`,
    "src/tools/a.ts": `import {
  b,
} from './b.ts'`,
    "src/tools/b.ts": `import { a } from "./a.ts"`,
    "src/tools/side.ts": "",
    "src/sim/re.ts": "",
    "src/tools/inline.ts": "",
    "src/tools/types.ts": "",
    "src/tools/lazy.ts": "",
    "src/tools/unused.ts": "",
  })
  assert.deepEqual(importClosure(["src/tools/build-map.ts"], root), [
    "src/sim/re.ts",
    "src/tools/a.ts",
    "src/tools/b.ts",
    "src/tools/build-map.ts",
    "src/tools/inline.ts", // Node runs it for its effects, its types stripped
    "src/tools/lazy.ts",
    "src/tools/side.ts",
  ])
})

test("an import the key cannot follow throws rather than leaving its file out", () => {
  for (const call of [
    "await import(`./lazy.ts`)",
    'await import(/* @vite-ignore */ "./lazy.ts")',
    "await import(name)",
    'await import("./" + name)',
    'require("./lazy.ts")',
  ]) {
    const root = repo({ "src/tools/build-map.ts": call, "src/tools/lazy.ts": "" })
    assert.throws(
      () => importClosure(["src/tools/build-map.ts"], root),
      /src\/tools\/build-map\.ts: cannot follow /,
      call,
    )
  }
})

test("an import of a file that is not there throws, naming it", () => {
  const root = repo({ "src/tools/build-map.ts": `import { gone } from "./gone.ts"` })
  assert.throws(
    () => importClosure(["src/tools/build-map.ts"], root),
    /src\/tools\/build-map\.ts imports \.\/gone\.ts, which is not a file/,
  )
})

const PROGRAM = {
  "src/tools/build-cut.ts": `import { CELL } from "./terrain.ts"\nconsole.log(CELL)`,
  "src/tools/terrain.ts": "export const CELL = 4\nexport const UNREAD = 1",
  "src/tools/bake-worker.ts": `const { LAMPS } = await import("../sim/lamps.ts")\nconsole.log(LAMPS)`,
  "src/sim/lamps.ts": "export const LAMPS = 3",
  "data/raw.lock.json": lock({ "a.bin": ["1", "s"] }),
  "data/parts/lucido.json": '{\n  "ctr": ["23D11"]\n}\n',
}

test("a map's key moves with what its programs run and what they read, and with nothing else", async () => {
  const keyOf = async (files: Record<string, string>) =>
    (await mapKeys(["cesena"], repo({ ...PROGRAM, ...files })))["cesena"]!
  const key = await keyOf({})
  assert.match(key.map, /^[\da-f]{64}$/)
  const same: ReadonlyArray<Record<string, string>> = [
    {},
    { "src/hud/index.ts": "export const HUD = 2" },
    { "data/parts/.DS_Store": "finder" },
    // a manifest as Git for Windows checks it out
    { "data/parts/lucido.json": '{\r\n  "ctr": ["23D11"]\r\n}\r\n' },
    { "package.json": '{"scripts":{"dev":"vite"}}' },
    // a comment, a type, a formatting and an export no program reads
    {
      "src/tools/terrain.ts":
        "/** Cells, m. */\nexport   const CELL: number = 4\nexport const UNREAD = 2\nexport type T = 1",
    },
    // a file pinned to another release, its bytes the same
    { "data/raw.lock.json": lock({ "a.bin": ["1", "another source"] }) },
    // a pinned file, whose bytes fetch-raw checks against the lock's hash
    { "data/raw/a.bin": "a" },
  ]
  for (const files of same) assert.deepEqual(await keyOf(files), key, JSON.stringify(files))
  const moved: ReadonlyArray<Record<string, string>> = [
    { "src/tools/terrain.ts": "export const CELL = 2" },
    { "data/raw.lock.json": lock({ "a.bin": ["2", "s"] }) },
    { "data/raw.lock.json": lock({ "b.bin": ["1", "s"] }) },
    { "data/parts/lucido.json": '{"ctr10k":[]}' },
    { "data/parts/cisa.json": "{}" },
    // a file the lock does not list, which the build may read
    { "data/raw/rt/ctr/extra.shp.gz": "a sheet" },
  ]
  for (const files of moved) {
    const { cut, map } = await keyOf(files)
    assert.notEqual(cut, key.cut, JSON.stringify(files))
    assert.notEqual(map, key.map, JSON.stringify(files))
  }
})

test("a change to the baked tables' code moves the map's key and leaves its cut's", async () => {
  const [before, after] = await Promise.all(
    [{}, { "src/sim/lamps.ts": "export const LAMPS = 4" }].map((files) =>
      mapKeys(["lunigiana"], repo({ ...PROGRAM, ...files })),
    ),
  )
  assert.equal(after!["lunigiana"]!.cut, before!["lunigiana"]!.cut)
  assert.notEqual(after!["lunigiana"]!.map, before!["lunigiana"]!.map)
})

test("a change to the code that carries a bake to the store moves its key and the map's, a comment there neither", async () => {
  const bakes = Object.fromEntries(
    ["bells", "farms", "floors", "lamps", "lanes", "mouths", "parked"].map((bake) => [
      `src/tools/bakes/${bake}.ts`,
      `console.log("${bake}")`,
    ]),
  )
  const keysOf = async (files: Record<string, string>) => {
    const root = repo({ ...bakes, ...files })
    const { cut, map } = (await mapKeys(["cesena"], root))["cesena"]!
    return { cut, map, farms: (await bakeKeys("cesena", "h", root)).get("farms") }
  }
  const before = await keysOf({})
  for (const name of BAKE_CARRIERS) {
    const path = `src/tools/${name}`,
      after = await keysOf({ [path]: `console.log("another way")` })
    assert.equal(after.cut, before.cut, name)
    assert.notEqual(after.map, before.map, name)
    assert.notEqual(after.farms, before.farms, name)
    assert.deepEqual(await keysOf({ [path]: `// why\nconsole.log("${name}")` }), before, name)
  }
  const { cut, farms, map } = await keysOf({ "src/tools/bakes/lamps.ts": `console.log("bright")` })
  assert.deepEqual({ cut, farms, map }, before)
})

test("each region has keys of its own", async () => {
  const keys = Object.values(await mapKeys(["lunigiana", "cesena"], repo(PROGRAM)))
  assert.equal(new Set(keys.flatMap(({ cut, map }) => [cut, map])).size, 4)
})

test("the maps pnpm maps builds are regions with a file each", () => {
  const files = MAPS.map((region) => regionFromArgs(["--region", region]).file)
  assert.deepEqual(files, ["monzone", "cesena", "lunigiana-l"])
})
