// The SHA-256 of a file, worked out once for as long as the file stands as it was. What is checked by
// its bytes is checked often: data/raw against its lock when a map build starts and at the end of each
// region's stages (fetch-raw.ts), and all that the tests read, before a run and after it
// (test-memo.ts), 0.7 GB each time. So a digest is remembered under what the file system says of its
// file (its device, inode, size, time of writing and ctime, which a rewrite moves even when it puts
// that time back), as git's index remembers it, in this process and, through `RECORD`, in this
// checkout's next ones: a file written again, replaced, renamed or linked is read again, and one
// cloned from the store, whose digest is known, not even once.
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import * as v from "valibot"

/** Where this checkout remembers them, beside node's compile cache. */
const RECORD = join(import.meta.dirname, "../../node_modules/.cache/file-digests.json")

const RecordSchema = v.record(v.string(), v.string())

/** The digests kept at most, the newest: a checkout's raw inputs, maps and sources are some 5,400 files. */
const MOST = 20_000

/** Ms since a file was written for its digest to be remembered: written once more within a tick of the file system's clock, it would look the same. */
const SETTLED = 1000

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

/** Digests remembered through the file `record`: `of`, the digest of the file at a path, `know`, which remembers one without reading the file, and `save`, which writes `record` when there are new ones. */
export const fileDigests = (record: string) => {
  let known: Map<string, string> | undefined,
    more = false
  const remembered = (): Map<string, string> => {
    try {
      return new Map(
        Object.entries(v.parse(RecordSchema, JSON.parse(readFileSync(record, "utf8")))),
      )
    } catch {
      return new Map() // none yet, or one cut short
    }
  }
  /** The file at `path` as the file system tells it from what it was before anything of it last changed. */
  const seen = (path: string) => {
    const now = Date.now(),
      { dev, ino, size, mtimeNs, mtimeMs, ctimeNs } = statSync(path, { bigint: true })
    return {
      file: `${dev} ${ino} ${size} ${mtimeNs} ${ctimeNs}`,
      bytes: Number(size),
      settled: Number(mtimeMs) + SETTLED < now,
    }
  }
  const remember = ({ file, settled }: ReturnType<typeof seen>, sha256: string): void => {
    if (!settled) return
    known ??= remembered()
    known.set(file, sha256)
    more = true
  }
  return {
    of: (path: string): Digest => {
      known ??= remembered()
      const stat = seen(path),
        held = known.get(stat.file)
      if (held !== undefined) return { sha256: held, bytes: stat.bytes }
      const digest = digestOf(readFileSync(path))
      remember(stat, digest.sha256)
      return digest
    },
    know: (path: string, sha256: string): void => remember(seen(path), sha256),
    save: (): void => {
      if (!more) return
      mkdirSync(dirname(record), { recursive: true })
      writeFileSync(record, JSON.stringify(Object.fromEntries([...known!].slice(-MOST))))
    },
  }
}

const own = fileDigests(RECORD)
process.on("exit", own.save)

/** The SHA-256 and size of the file at `path`, read again only when it changed since this checkout last asked. */
export const digestOfFile = own.of

/** Tells this checkout that the file at `path` holds the bytes of `sha256`, as one just copied from them does, so `digestOfFile` need not read it. */
export const knowDigest = own.know
