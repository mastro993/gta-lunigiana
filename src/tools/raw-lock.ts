// The pin of the map's raw inputs (issue #6). `data/raw/` is gitignored: git cannot delta its
// deflated files, so each rebuilt input added a whole copy to the pack. `data/raw.lock.json`
// (tracked) maps each file in it, by its path under `data/raw`, to its SHA-256, its size, the release
// asset that holds it (`raw-YYYYMMDD/<path with / as .>`, in `REPO`'s releases, or first in a
// contributor's fork's, `from`, until `mirror-raw` copies it) and where it came from. The fetch tools
// record each file they write (`recordSource`): its digest and source with no asset, fetched but not
// pinned, until `pnpm pin-raw` uploads those bytes; `pnpm fetch-raw` downloads what the lock pins.
// On disk the lock keeps under 1 MB (the tracked-file limit) as parts grow it: see `FileSchema`.

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"

import * as v from "valibot"

const ROOT = join(import.meta.dirname, "../..")
/** The raw inputs, gitignored. */
export const RAW_DIR = join(ROOT, "data/raw")
/** The lock, tracked. */
export const LOCK_PATH = join(ROOT, "data/raw.lock.json")
/** The repository whose releases hold the pinned inputs, named so a fork's clone fetches them too. */
export const REPO = "mastro993/gta-lunigiana"

/**
 * A file's path under `data/raw`, `/`-separated. Each part keeps to the characters GitHub keeps in
 * an asset's name and never starts with a dot (no `..`, and dotfiles such as `.DS_Store` are not
 * inputs).
 */
const PATH = /^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/
/** A release asset: the tag (`raw-` and the UTC day, `-2`, `-3`… past the first) and the name. */
const ASSET = /^(raw-\d{8}(?:-\d+)?)\/([\w-][\w.-]*)$/

/** Where a source breaks into steps: before each `; then`, so the steps that sources share are alike. */
const STEP = /(?=; then)/

const Fields = {
  sha256: v.pipe(v.string(), v.regex(/^[\da-f]{64}$/)),
  bytes: v.pipe(v.number(), v.safeInteger(), v.minValue(0)),
  source: v.pipe(v.string(), v.nonEmpty()),
}
// Strict, so a pinned entry with a broken asset fails instead of reading as fetched. `from` is the
// fork (`owner/repo`) a contributor without write access pinned it to.
const PinnedSchema = v.strictObject({
  ...Fields,
  asset: v.pipe(v.string(), v.regex(ASSET)),
  from: v.optional(v.pipe(v.string(), v.regex(/^[A-Za-z\d][A-Za-z\d-]*\/[\w-][\w.-]*$/))),
})
const FetchedSchema = v.strictObject(Fields)
const LockSchema = v.record(
  v.pipe(v.string(), v.regex(PATH)),
  v.union([PinnedSchema, FetchedSchema]),
)

/** A table index in a lock file. */
const Index = v.pipe(v.number(), v.safeInteger(), v.minValue(0))
/** A SHA-256 in a lock file: base64url's 43 characters, where hex takes 64 (93 KB of 4,454 files' lock). */
const Sha = v.pipe(
  v.string(),
  v.regex(/^[\w-]{43}$/),
  v.transform((sha) => Buffer.from(sha, "base64url").toString("hex")),
)
/**
 * The lock as `data/raw.lock.json` holds it, which keeps the file small (1.13 MB as one object of
 * entries per file, 0.37 MB so; a part adds 0.05–0.1 MB):
 * - `segments` and `sources`: a source is a chain of steps, each beginning `; then`, and the chains
 *   of the DTM tiles (up to 9 KB each) share most of their steps, so each distinct step is held
 *   once and a source is the list of its steps' indices in `segments`; each distinct source once;
 * - `tags`: the releases the assets lie under, each its tag, in `REPO`, or `owner/repo/` and the
 *   tag in a fork a contributor pinned to (an entry's `from`, which two forks can share a tag in);
 * - `files`: a file's `[sha256, bytes, source]`, its hash in base64url (`Sha`), a pinned one's `[…, tag]` or, for an asset not
 *   named after its path (`assetName`), `[…, tag, name]`, the indices into `sources` and `tags`.
 */
const FileSchema = v.strictObject({
  segments: v.array(v.string()),
  sources: v.array(v.pipe(v.array(Index), v.nonEmpty())),
  tags: v.array(v.string()),
  files: v.record(
    v.string(),
    v.union([
      v.strictTuple([Sha, v.number(), Index]),
      v.strictTuple([Sha, v.number(), Index, Index]),
      v.strictTuple([Sha, v.number(), Index, Index, v.string()]),
    ]),
  ),
})

/**
 * A pinned file: its bytes' SHA-256 and count, the asset holding them, the fork it was pinned to
 * when not `REPO`, and where they came from.
 */
export type Pinned = v.InferOutput<typeof PinnedSchema>
/** A file a fetch tool wrote and `pin-raw` has not uploaded: the digest of the bytes it wrote, and their source. */
type Fetched = v.InferOutput<typeof FetchedSchema>
/** A lock entry: pinned, or fetched and waiting for `pin-raw`. */
export type Entry = Pinned | Fetched
/** The lock: an entry per file, by its path under `data/raw`. */
export type Lock = Readonly<Record<string, Entry>>

/** Whether `entry` is pinned (it has an asset). */
export const isPinned = (entry: Entry): entry is Pinned => "asset" in entry

/** A file's bytes: their SHA-256 and their count. */
export interface Digest {
  readonly sha256: string
  readonly bytes: number
}

/** The SHA-256 and size of `bytes`. */
export const digestOf = (bytes: Buffer): Digest => ({
  sha256: createHash("sha256").update(bytes).digest("hex"),
  bytes: bytes.length,
})

/** `list[index]`, or a lock file without it fails. */
const held = <T>(list: ReadonlyArray<T>, index: number, what: string): T => {
  if (index >= list.length) throw new Error(`the lock names ${what} ${index} of ${list.length}`)
  return list[index]!
}

/** A pinned entry's asset and fork, from its release in `tags` and its asset `name`, if not its path's. */
const pinnedAt = (release: string, name: string | undefined, file: string) => {
  const at = release.lastIndexOf("/"),
    asset = `${release.slice(at + 1)}/${name ?? assetName(file)}`
  return at < 0 ? { asset } : { asset, from: release.slice(0, at) }
}

/** The lock at `path`; an empty one when there is none yet. Throws on an entry it cannot read. */
export const readLock = (path = LOCK_PATH): Lock => {
  if (!existsSync(path)) return {}
  const { segments, sources, tags, files } = v.parse(
    FileSchema,
    JSON.parse(readFileSync(path, "utf8")),
  )
  const text = sources.map((steps) => steps.map((i) => held(segments, i, "segment")).join(""))
  return v.parse(
    LockSchema,
    Object.fromEntries(
      Object.entries(files).map(([file, [sha256, bytes, source, tag, name]]) => {
        const fetched = { sha256, bytes, source: held(text, source, "source") }
        return [
          file,
          tag === undefined
            ? fetched
            : { ...fetched, ...pinnedAt(held(tags, tag, "tag"), name, file) },
        ]
      }),
    ),
  )
}

/** The index of `item` in `list`, which `item` joins when it is not there. */
const indexIn = <T>(list: Array<T>, item: T): number => {
  const at = list.indexOf(item)
  return at >= 0 ? at : list.push(item) - 1
}

/** A lock file's block: `items` one to a line, between `open` and `close`, as the value of `key`. */
const block = (key: string, open: string, items: ReadonlyArray<string>, close: string): string =>
  items.length === 0
    ? `  "${key}": ${open}${close}`
    : `  "${key}": ${open}\n${items.map((item) => `    ${item}`).join(",\n")}\n  ${close}`

/** Writes `lock` to `path`: entries sorted by path, one to a line, in the form `FileSchema` describes. */
export const writeLock = (lock: Lock, path = LOCK_PATH): void => {
  const segments: Array<string> = [],
    sources: Array<string> = [],
    tags: Array<string> = []
  const files = Object.keys(lock)
    .sort()
    .map((file) => {
      const entry = lock[file]!,
        steps = entry.source.split(STEP).map((step) => indexIn(segments, step))
      const row: Array<string | number> = [
        Buffer.from(entry.sha256, "hex").toString("base64url"),
        entry.bytes,
        indexIn(sources, JSON.stringify(steps)),
      ]
      if (isPinned(entry)) {
        const { tag, name } = splitAsset(entry.asset)
        row.push(indexIn(tags, entry.from === undefined ? tag : `${entry.from}/${tag}`))
        if (name !== assetName(file)) row.push(name)
      }
      return `${JSON.stringify(file)}: ${JSON.stringify(row)}`
    })
  const json = (item: string) => JSON.stringify(item)
  writeFileSync(
    path,
    `{\n${[
      block("segments", "[", segments.map(json), "]"),
      block("sources", "[", sources, "]"),
      block("tags", "[", tags.map(json), "]"),
      block("files", "{", files, "}"),
    ].join(",\n")}\n}\n`,
  )
}

/** Runs the GitHub CLI with `args` and returns what it prints. */
export type Gh = (args: ReadonlyArray<string>) => string

/** The GitHub CLI on the PATH (signed in, or GH_TOKEN set); its errors and progress go to stderr. */
export const gh: Gh = (args) =>
  execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] })

/** Blocks for `ms` milliseconds: `gh` runs synchronously, and so do the tools that call it. */
export const sleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/** Runs `send`, and again after each of `waits` (ms, through `wait`) while it throws; throws the last error. */
export const withRetries = (
  send: () => void,
  waits: ReadonlyArray<number>,
  wait: (ms: number) => void,
): void => {
  for (let k = 0; ; k++)
    try {
      send()
      return
    } catch (error) {
      if (k >= waits.length) throw error
      wait(waits[k]!)
    }
}

/** The GitHub CLI's JSON reply to `args` through `run`, parsed by `schema`. */
export const ghJson = <S extends v.GenericSchema>(
  run: Gh,
  schema: S,
  args: ReadonlyArray<string>,
): v.InferOutput<S> => v.parse(schema, JSON.parse(run(args)))

/**
 * An asset of one of `REPO`'s releases: its digest, and whether anyone can download it (its upload
 * finished, in a published release).
 */
export interface Held extends Digest {
  readonly uploaded: boolean
}

/** One of `REPO`'s releases: whether it is a draft (a `gh release create` cut short), and its assets. */
export interface Release {
  readonly draft: boolean
  readonly assets: ReadonlyMap<string, Held>
}

/** Whether `held`, an asset of `REPO`, can be downloaded and holds the bytes `pin` pins. */
export const holds = (held: Held | undefined, pin: Digest): boolean =>
  held !== undefined && held.uploaded && held.sha256 === pin.sha256 && held.bytes === pin.bytes

/** `REPO`'s releases among `tags` that exist, by tag. */
export const releaseAssets = (tags: Iterable<string>, run: Gh): Map<string, Release> => {
  const wanted = new Set(tags),
    releases = new Map<string, Release>()
  if (wanted.size === 0) return releases
  const list = ["release", "list", "--repo", REPO, "--limit", "1000", "--json", "tagName"]
  for (const tag of run([...list, "--jq", ".[].tagName"]).split("\n")) {
    if (!wanted.has(tag)) continue
    const [draft, ...lines] = run([
      "release",
      "view",
      tag,
      "--repo",
      REPO,
      "--json",
      "isDraft,assets",
      "--jq",
      '(.isDraft | tostring), (.assets[] | "\\(.name) \\(.size) \\(.digest) \\(.state)")',
    ]).split("\n")
    const assets = new Map<string, Held>()
    for (const line of lines.filter((l) => l !== "")) {
      const [name, size, digest, state] = line.split(" ")
      assets.set(name!, {
        sha256: digest!.replace(/^sha256:/, ""),
        bytes: Number(size),
        uploaded: state === "uploaded" && draft !== "true",
      })
    }
    releases.set(tag, { draft: draft === "true", assets })
  }
  return releases
}

/** The asset name of the file at `path` under `data/raw`: its path with `/` as `.`. */
export const assetName = (path: string): string => path.replaceAll("/", ".")

/** The tag and name of `asset` (`raw-20261030/rt.dtm.bin`). */
export const splitAsset = (asset: string): { readonly tag: string; readonly name: string } => {
  const [, tag, name] = ASSET.exec(asset)!
  return { tag: tag!, name: name! }
}

/**
 * Where `pin`'s asset can be downloaded, in the order to try: its release in `REPO`, and in the fork
 * it was pinned to (`from`), which holds it until `mirror-raw` copies it. A release asset's own URL
 * needs no sign-in and counts against no API limit.
 */
export const assetUrls = (pin: Pinned): Array<string> =>
  [REPO, ...(pin.from === undefined ? [] : [pin.from])].map(
    (repo) => `https://github.com/${repo}/releases/download/${pin.asset}`,
  )

/** Every file under `dir` by its `/`-separated path, sorted, skipping dotfiles and dot-folders. */
export const rawFiles = (dir = RAW_DIR): Array<string> =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join("/"))
        .filter((path) => !path.split("/").some((part) => part.startsWith(".")))
        .sort()
    : []

/** The digest of every file under `dir` (`rawFiles`), by path. */
export const digests = (dir = RAW_DIR): Map<string, Digest> =>
  new Map(rawFiles(dir).map((path) => [path, digestOf(readFileSync(join(dir, path)))]))

/** `what`, stamped with today's UTC date: the source of a download that changes over time. */
export const fetchedToday = (what: string): string =>
  `${what}, fetched ${new Date().toISOString().slice(0, 10)}`

/**
 * Records that a fetch tool holds `file` (under `raw`) from `source`. An entry already recording
 * these bytes, pinned or fetched, stays as it is; otherwise the file becomes fetched, with the
 * digest of its bytes, for `pin-raw`.
 */
export const recordSource = (
  file: string,
  source: string,
  raw = RAW_DIR,
  lockPath = LOCK_PATH,
): void => {
  const path = relative(raw, file).split(sep).join("/")
  if (!PATH.test(path)) throw new Error(`${file} is not a raw input under ${raw}`)
  const lock = readLock(lockPath),
    digest = digestOf(readFileSync(file))
  if (lock[path]?.sha256 === digest.sha256) return
  writeLock({ ...lock, [path]: { ...digest, source } }, lockPath)
}

/**
 * Writes `bytes`, packed (gzip at level 9 by default), to `file` under `raw` (data/raw), unless the
 * file there already unpacks to the same bytes, so another zlib never churns a pinned file; then
 * records it with where the bytes came from (`recordSource`). `fetch-rt` and `fetch-lig` write their
 * inputs through it.
 */
export const writeRaw = (
  file: string,
  bytes: Buffer,
  source: string,
  pack: (b: Buffer) => Buffer = (b) => gzipSync(b, { level: 9 }),
  unpack: (b: Buffer) => Buffer = gunzipSync,
  raw = RAW_DIR,
  lockPath = LOCK_PATH,
): void => {
  if (!existsSync(file) || !unpack(readFileSync(file)).equals(bytes)) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, pack(bytes))
    console.log(`wrote ${relative(ROOT, file)}`)
  }
  recordSource(file, source, raw, lockPath)
}

/** The source the lock records for `file` under data/raw; undefined when it records none. */
export const lockedSource = (file: string): string | undefined =>
  readLock()[relative(RAW_DIR, file).split(sep).join("/")]?.source

/** Deletes `file` under `raw` (data/raw), an input its fetch tool no longer writes, and its lock entry. */
export const dropRaw = (file: string, raw = RAW_DIR, lockPath = LOCK_PATH): void => {
  const path = relative(raw, file).split(sep).join("/")
  if (!PATH.test(path)) throw new Error(`${file} is not a raw input under ${raw}`)
  rmSync(file)
  const { [path]: _gone, ...lock } = readLock(lockPath)
  writeLock(lock, lockPath)
  console.log(`removed ${relative(ROOT, file)}`)
}
