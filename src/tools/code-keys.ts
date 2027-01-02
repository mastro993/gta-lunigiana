// The code (`programCode`) of many programs, each worked out once for as long as what it was made from
// stands as it was: bundling every test file takes over a minute of CPU, and an edit reaches few of
// them. A bundle is made from the files the bundler names as its modules, the `package.json`s that led
// it to them, the npm packages installed, code-key.ts and this file, so a program's code is
// remembered under the state of those (test-memo.ts's `states`), for every checkout on the machine,
// and the programs of another state are bundled again.
//
// They are bundled in processes that end, one after another: the bundler keeps the memory it took
// until its process does, 2 to 6 GB for the slow tests' files together, which whoever starts the tests
// would hold beside them. Each is this file run as node src/tools/code-keys.ts <root> <entry>…, which
// prints, as JSON, each entry's key and modules in turn, null for one whose code cannot be followed.
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

import * as v from "valibot"

import { programCode } from "./code-key.ts"
import { pool } from "./net.ts"

const CodeSchema = v.object({ key: v.string(), modules: v.array(v.string()) })

/** A program's key and modules (`ProgramCode`) as JSON holds them, or null for one whose code cannot be followed. */
export type Code = v.InferOutput<typeof CodeSchema> | null

/** What is remembered of one program: its code under each state of what that was made from, the newest first. */
const KnownSchema = v.array(v.object({ ...CodeSchema.entries, state: v.string() }))

/** States remembered of one program: main's, and those of the branches worked on beside it. */
const STATES = 8

/** What the name of a program's record starts with: they lie among test-memo.ts's passes. */
export const RECORD = "code-"

/** What every bundle is made from besides its modules and what leads to them: pnpm's list of the packages installed, and how it is bundled and remembered. */
const ALL_FROM = [
  "node_modules/.pnpm/lock.yaml",
  join(import.meta.dirname, "code-key.ts"),
  import.meta.filename,
]

/** What a bundle of `modules` is made from: them, the `package.json` of every folder over one, whose entry points lead an import to it, there or not, and `ALL_FROM`. */
const madeFrom = (modules: ReadonlyArray<string>): Array<string> => {
  const folders = new Set<string>()
  for (const path of modules)
    for (let at = dirname(path); !folders.has(at); at = dirname(at)) folders.add(at)
  return [...modules, ...Array.from(folders, (at) => join(at, "package.json")), ...ALL_FROM]
}

/** How long before `Date.now()` the time a file is given may lie, ms: on Linux it is that of the clock's last tick, up to 10 ms ago. */
const TICK = 20

/** Programs one process bundles: 48 take 1 GB at most. */
const AT_A_TIME = 48

/** Programs bundled at once: 8 take as long as all together and a third of the memory. */
const AT_ONCE = 8

/** The code of each program of `entries`, in turn, bundled in processes that end. */
const bundled = (root: string, entries: ReadonlyArray<string>): Array<Code> => {
  const codes: Array<Code> = []
  for (let k = 0; k < entries.length; k += AT_A_TIME) {
    const printed = execFileSync(
      process.execPath,
      [import.meta.filename, root, ...entries.slice(k, k + AT_A_TIME)],
      { encoding: "utf8", maxBuffer: Infinity, stdio: ["ignore", "pipe", "inherit"] },
    )
    codes.push(...v.parse(v.array(v.nullable(CodeSchema)), JSON.parse(printed)))
  }
  return codes
}

/**
 * The code of each program of `entries` (paths from `root`), in turn, remembered in the directory
 * `dir`, a file a program. `stateOf` says what is at a list of paths, asking each but once, and
 * `bundle` works out the codes that are not remembered. A program touched as it was bundled, or just
 * before, has a key that no other run will have: what the bundler read of it may not be what runs.
 */
export const codesOf = (
  root: string,
  entries: ReadonlyArray<string>,
  stateOf: (paths: ReadonlyArray<string>) => string,
  dir: string,
  bundle = bundled,
): Array<Code> => {
  const since = Date.now() - TICK,
    recordOf = (entry: string) => join(dir, `${RECORD}${encodeURIComponent(entry)}.json`)
  const remembered = (entry: string): v.InferOutput<typeof KnownSchema> => {
    try {
      return v.parse(KnownSchema, JSON.parse(readFileSync(recordOf(entry), "utf8")))
    } catch {
      return [] // none yet, or one cut short
    }
  }
  const codes = new Map<string, Code>()
  for (const entry of entries) {
    const held = remembered(entry).find(
      ({ modules, state }) => stateOf(madeFrom(modules)) === state,
    )
    if (held !== undefined) codes.set(entry, held)
  }
  const left = entries.filter((entry) => !codes.has(entry))
  if (left.length > 0) {
    const times = new Map<string, number>()
    /** When `path` was last touched, ms, or 0 where nothing is. */
    const touched = (path: string): number => {
      let at = times.get(path)
      if (at === undefined) {
        at = statSync(resolve(root, path), { throwIfNoEntry: false })?.ctimeMs ?? 0
        times.set(path, at)
      }
      return at
    }
    mkdirSync(dir, { recursive: true })
    for (const [k, code] of bundle(root, left).entries()) {
      const entry = left[k]!
      codes.set(entry, code)
      if (code === null) continue
      const from = madeFrom(code.modules),
        state = stateOf(from)
      // What stands there now may not be what the bundler read: it was touched since, or a module is gone.
      if (
        from.some((path) => touched(path) >= since) ||
        code.modules.some((path) => touched(path) === 0)
      ) {
        codes.set(entry, { ...code, key: randomUUID() })
        continue
      }
      // Beside what stands there now: a run in another checkout may have written its own meanwhile.
      const others = remembered(entry).filter((held) => held.state !== state)
      writeFileSync(
        recordOf(entry),
        JSON.stringify([{ ...code, state }, ...others].slice(0, STATES)),
      )
    }
  }
  return entries.map((entry) => codes.get(entry)!)
}

if (import.meta.main) {
  const [root, ...entries] = process.argv.slice(2)
  const codes = await pool(entries, AT_ONCE, async (entry): Promise<Code> => {
    try {
      const { key, modules } = await programCode(entry, root!)
      return { key, modules: [...modules] }
    } catch {
      return null
    }
  })
  process.stdout.write(JSON.stringify(codes))
}
