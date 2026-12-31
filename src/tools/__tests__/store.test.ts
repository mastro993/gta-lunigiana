import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"

import { keepFiles, madeEntry, replaceWith, storeDir, storedEntry } from "../store.ts"
import { tempDir, write } from "./git-repo.ts"

let store = ""
beforeEach(() => {
  store = tempDir("store-")
  process.env["GTA_LUNIGIANA_STORE"] = store
})
afterEach(() => {
  delete process.env["GTA_LUNIGIANA_STORE"]
})

/** What an entry's `make` does here: one file holding `text`. */
const making = (text: string) => (dir: string) => writeFileSync(join(dir, "map.bin"), text)

test("the store is the home cache's folder, or where GTA_LUNIGIANA_STORE says, or none when it is empty", () => {
  assert.equal(storeDir(), store)
  process.env["GTA_LUNIGIANA_STORE"] = ""
  assert.equal(storeDir(), undefined)
  delete process.env["GTA_LUNIGIANA_STORE"]
  assert.equal(storeDir(), join(homedir(), ".cache/gta-lunigiana"))
})

test("an entry is made once and found again under its key", async () => {
  assert.equal(storedEntry("maps", "k1"), undefined)
  const entry = await madeEntry("maps", "k1", making("first"))
  assert.equal(storedEntry("maps", "k1"), entry)
  assert.equal(await madeEntry("maps", "k1", () => assert.fail("made again")), entry)
  assert.equal(readFileSync(join(entry, "map.bin"), "utf8"), "first")
  assert.equal(await madeEntry("maps", "k1", making("forced"), true), entry)
  assert.equal(readFileSync(join(entry, "map.bin"), "utf8"), "forced")
})

test("a make that fails leaves no entry, nor half of one", async () => {
  await assert.rejects(
    madeEntry("cuts", "k1", (dir) => {
      writeFileSync(join(dir, "half.bin"), "half")
      throw new Error("out of memory")
    }),
    /out of memory/,
  )
  assert.deepEqual(readdirSync(join(store, "cuts")), [])
})

test("two processes making one entry at once keep the first whole", async () => {
  const [a, b] = await Promise.all(
    ["a", "b"].map((text) =>
      madeEntry("bakes", "k1", async (dir) => {
        await setImmediate()
        making(text)(dir)
      }),
    ),
  )
  assert.equal(a, b)
  assert.deepEqual(readdirSync(join(store, "bakes")), ["k1"])
})

test("with the store off an entry is made in a folder of its own, each time", async () => {
  process.env["GTA_LUNIGIANA_STORE"] = ""
  const first = await madeEntry("maps", "k1", making("first")),
    second = await madeEntry("maps", "k1", making("second"))
  assert.notEqual(first, second)
  assert.equal(readFileSync(join(first, "map.bin"), "utf8"), "first")
  assert.deepEqual(readdirSync(store), [])
})

test("the entries used last are kept, the oldest dropped", async () => {
  for (let k = 0; k < 9; k++) {
    const entry = await madeEntry("cuts", `k${k}`, making(String(k)))
    utimesSync(entry, k, k)
  }
  // k0 is the oldest, but used now; the ninth entry before took its turn.
  assert.equal(storedEntry("cuts", "k0"), undefined)
  assert.ok(storedEntry("cuts", "k1") !== undefined)
  await madeEntry("cuts", "k9", making("9"))
  assert.deepEqual(readdirSync(join(store, "cuts")).sort(), [
    "k1",
    "k3",
    "k4",
    "k5",
    "k6",
    "k7",
    "k8",
    "k9",
  ])
})

test("a folder a killed build left is swept once it is a day old", async () => {
  mkdirSync(join(store, "cuts/.tmp-old"), { recursive: true })
  mkdirSync(join(store, "cuts/.tmp-new"))
  const twoDaysAgo = Date.now() / 1000 - 2 * 24 * 60 * 60
  utimesSync(join(store, "cuts/.tmp-old"), twoDaysAgo, twoDaysAgo)
  await madeEntry("cuts", "k1", making("1"))
  assert.deepEqual(readdirSync(join(store, "cuts")).sort(), [".tmp-new", "k1"])
})

/** Declares a test that copies files, run the way this system does and the way Linux does, which any system can. */
const cloning = (name: string, check: () => void | Promise<void>): void => {
  const own = process.platform
  for (const platform of new Set([own, "linux"]))
    test(`${name} (${platform})`, async () => {
      Object.defineProperty(process, "platform", { value: platform })
      try {
        await check()
      } finally {
        Object.defineProperty(process, "platform", { value: own })
      }
    })
}

cloning("a clone put in place of a map replaces it whole, and is the checkout's own", async () => {
  const entry = await madeEntry("maps", "k1", (dir) =>
    write(dir, { "monzone/0_0.bin": "new", "monzone.bin": "global" }),
  )
  const checkout = tempDir("checkout-")
  write(checkout, { "monzone/0_0.bin": "old", "monzone/9_9.bin": "a tile the new map drops" })
  replaceWith([
    [join(entry, "monzone.bin"), join(checkout, "monzone.bin")],
    [join(entry, "monzone"), join(checkout, "monzone")],
  ])
  assert.deepEqual(readdirSync(checkout).sort(), ["monzone", "monzone.bin"])
  assert.deepEqual(readdirSync(join(checkout, "monzone")), ["0_0.bin"])
  writeFileSync(join(checkout, "monzone/0_0.bin"), "edited")
  assert.equal(readFileSync(join(entry, "monzone/0_0.bin"), "utf8"), "new")
})

cloning("keepFiles keeps the files named to it, those of one name in two folders apart", () => {
  const raw = join(tempDir("raw-"), "raw"),
    entries = join(store, "raw")
  write(raw, { "ucs/lucido.json": "ucs", "osm/lucido.json": "osm", "notes.txt": "mine" })
  mkdirSync(entries)
  writeFileSync(join(entries, "h2"), "already here")
  keepFiles(
    raw,
    new Map([
      ["ucs/lucido.json", "h1"],
      ["osm/lucido.json", "h2"],
    ]),
    entries,
  )
  assert.deepEqual(readdirSync(entries).sort(), ["h1", "h2"])
  assert.equal(readFileSync(join(entries, "h1"), "utf8"), "ucs")
  assert.equal(readFileSync(join(entries, "h2"), "utf8"), "already here")
  assert.ok(existsSync(join(raw, "notes.txt")))
})

cloning(
  "keepFiles leaves the files a link names where they are, the folder itself or one in it linked",
  () => {
    const home = tempDir("raw-"),
      entries = join(store, "raw")
    write(home, { "real/dtm.bin": "dtm", "other/lucido.osm.gz": "osm" })
    // Junctions, the folder links any Windows account may make (a symlink needs a privilege there);
    // elsewhere the type is ignored.
    symlinkSync(join(home, "real"), join(home, "raw"), "junction")
    symlinkSync(join(home, "other"), join(home, "real/osm"), "junction")
    const names = new Map([
      ["dtm.bin", "h1"],
      ["osm/lucido.osm.gz", "h2"],
    ])
    keepFiles(join(home, "raw"), names, entries)
    assert.deepEqual(readdirSync(entries).sort(), ["h1", "h2"])
    for (const [path, name] of names)
      assert.equal(
        readFileSync(join(home, "raw", path), "utf8"),
        readFileSync(join(entries, name), "utf8"),
      )
    assert.ok(lstatSync(join(entries, "h2")).isFile())
  },
)

test("a clone that fails leaves what stands in its place, the first pair's too", async () => {
  const entry = await madeEntry("maps", "k1", (dir) => write(dir, { "monzone.bin": "new" })),
    checkout = tempDir("checkout-")
  write(checkout, { "monzone.bin": "old", "monzone/stamp.json": "old" })
  assert.throws(() =>
    replaceWith([
      [join(entry, "monzone.bin"), join(checkout, "monzone.bin")],
      [join(entry, "monzone"), join(checkout, "monzone")],
    ]),
  )
  assert.deepEqual(readdirSync(checkout).sort(), ["monzone", "monzone.bin"])
  assert.equal(readFileSync(join(checkout, "monzone.bin"), "utf8"), "old")
  assert.equal(readFileSync(join(checkout, "monzone/stamp.json"), "utf8"), "old")
})

test("processes that make and drop entries of one full store at once all succeed", async () => {
  const program = join(tempDir("maker-"), "maker.mjs"),
    url = pathToFileURL(join(import.meta.dirname, "../store.ts")).href
  writeFileSync(
    program,
    `import { madeEntry } from ${JSON.stringify(url)}
for (let k = 0; k < 40; k++) await madeEntry("cuts", process.argv[2] + k, () => undefined)`,
  )
  await Promise.all(
    ["a", "b", "c"].map((name) => promisify(execFile)(process.execPath, [program, name])),
  )
  assert.equal(readdirSync(join(store, "cuts")).filter((name) => !name.startsWith(".")).length, 8)
})
