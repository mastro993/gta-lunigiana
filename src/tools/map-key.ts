// The map inputs, and the keys the built maps are kept under. Run: node src/tools/map-key.ts prints
// each region's keys as JSON, which CI's caches are named by. The map inputs are every file a build
// depends on: the raw lock (whose hashes pin data/raw), the parts' manifests (data/parts, which the
// build reads for the sections' reach) and every source file whose code its programs import, followed from
// import to import, the baked tables' into src/sim and src/render.
//
// A key is a hash of what those files make the build do, not of their text: of its programs' code as
// `codeKey` gives it (bundled, tree-shaken and minified, the npm code they run included), the raw
// lock's hashes, any file data/raw holds past it, what the manifests say and V8's version, whose
// `Math.hypot` and `sqrt` the build calls. So a comment, a type, an export the build never reads or a
// new version of the linter leaves the maps as they are, and a program is as quick to go stale as
// what it imports: none reads the game's state or what draws it (map-key.test.ts).
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"

import { codeKey, digest, UNFOLLOWED, V8 } from "./code-key.ts"
import { BAKE_CARRIERS, PROGRAMS } from "./programs.ts"
import { rawFiles, readLock } from "./raw-lock.ts"

const ROOT = join(import.meta.dirname, "../..")

/** The maps `pnpm maps` builds, by region: the game's two, and the test region `pnpm test:map` checks. */
export const MAPS = ["lunigiana", "cesena", "lunigiana-l"] as const

const SPECIFIER = /\b(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g
/** An import or export of types alone: Node and the bundler strip it, so it brings in no code. */
const TYPES =
  /\b(?:import|export)\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+)\s+from\s*["'][^"']+["']/g

/** Every source file whose code `entries` (under `root`) import, themselves included, `/`-separated from `root`, sorted; an error names a file the same way. */
export const importClosure = (entries: ReadonlyArray<string>, root = ROOT): Array<string> => {
  const seen = new Set<string>(),
    stack = entries.map((entry) => resolve(root, entry)),
    named = (file: string) => relative(root, file).split(sep).join("/")
  for (let file = stack.pop(); file !== undefined; file = stack.pop()) {
    if (seen.has(file)) continue
    seen.add(file)
    const text = readFileSync(file, "utf8")
    const unfollowed = UNFOLLOWED.exec(text)
    if (unfollowed !== null)
      throw new Error(
        `${named(file)}: cannot follow ${text.slice(unfollowed.index, unfollowed.index + 40)}…`,
      )
    for (const [, specifier] of text.replaceAll(TYPES, "").matchAll(SPECIFIER)) {
      const target = resolve(dirname(file), specifier!)
      if (!existsSync(target))
        throw new Error(`${named(file)} imports ${specifier}, which is not a file`)
      stack.push(target)
    }
  }
  return [...seen].map(named).sort()
}

const manifests = (root: string): Array<string> => {
  const parts = join(root, "data/parts")
  return (existsSync(parts) ? readdirSync(parts).sort() : [])
    .filter((name) => name.endsWith(".json"))
    .map((name) => `data/parts/${name}`)
}

/** Where `programs` are, from the repository's root. */
const pathsOf = (programs: ReadonlyArray<string>) => programs.map((name) => `src/tools/${name}`)

/** The map inputs of the repository at `root`: every file whose change can move a built map, `/`-separated from `root`. */
export const mapInputs = (root = ROOT): Array<string> => [
  "data/raw.lock.json",
  ...manifests(root),
  ...new Set([
    ...importClosure(pathsOf([...PROGRAMS.cut, ...PROGRAMS.finish]), root),
    ...pathsOf(BAKE_CARRIERS),
  ]),
]

/** The keys of region `region`'s cut, everything but its baked tables, and of its map: 64 hex digits each. */
export interface MapKeys {
  readonly cut: string
  readonly map: string
}

/** The keys of the maps `regions` as the repository at `root` builds them, by region. */
export const mapKeys = async (
  regions: ReadonlyArray<string>,
  root = ROOT,
): Promise<Record<string, MapKeys>> => {
  const codeOf = (programs: ReadonlyArray<string>, alone = false) =>
    Promise.all(pathsOf(programs).map((entry) => codeKey(entry, root, alone)))
  const [cut, finish, carriers] = await Promise.all([
    codeOf(PROGRAMS.cut),
    codeOf(PROGRAMS.finish),
    codeOf(BAKE_CARRIERS, true),
  ])
  const lock = readLock(join(root, "data/raw.lock.json")),
    raw = join(root, "data/raw")
  const inputs = [
    ...cut,
    V8,
    ...Object.entries(lock).flatMap(([path, { sha256 }]) => [path, sha256]),
    // What data/raw holds past the lock, which fetch-raw leaves there: the build may read it.
    ...rawFiles(raw).flatMap((path) =>
      Object.hasOwn(lock, path) ? [] : [path, readFileSync(join(raw, path))],
    ),
    // What each says, as the build reads it: not its spacing, nor the line ends git gave it here.
    ...manifests(root).flatMap((path) => [
      path,
      JSON.stringify(JSON.parse(readFileSync(join(root, path), "utf8"))),
    ]),
  ]
  return Object.fromEntries(
    regions.map((region) => {
      const key = digest([region, ...inputs])
      return [region, { cut: key, map: digest([key, ...finish, ...carriers]) }]
    }),
  )
}

if (import.meta.main) console.log(JSON.stringify(await mapKeys(MAPS)))
