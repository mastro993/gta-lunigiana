// A file of doubles the build keeps out of memory (docs/standards/map.md, "build memory"): written
// and read in runs at whole-grid node indexes, and read whole into one array.
import { closeSync, openSync, readSync, rmSync, writeSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

/** Bytes of a double. */
const DOUBLE = 8

/** Bytes of a run of the file marked as written: 16 KB, a page of Apple silicon. */
const RUN = 1 << 14

/** The bytes of `values`, as a view over the same memory. */
const bytesOf = (values: Float64Array) =>
  Buffer.from(values.buffer, values.byteOffset, values.length * DOUBLE)

/** A file of doubles indexed like an array, in a temporary file with no name once open. */
export interface DoubleFile {
  /** Writes `values` from index `n` on; indexes never written (before the last one) read as 0. */
  readonly write: (n: number, values: Float64Array) => void
  /** Reads `into.length` doubles from index `n` on; those past the last one written are 0. */
  readonly read: (n: number, into: Float64Array) => void
  /** The first `length` doubles in one new array: the pages never written are never touched. */
  readonly whole: (length: number) => Float64Array
  /** Closes the file, which frees its disk space. */
  readonly close: () => void
}

/**
 * A new empty file in the temporary directory, named for `name` and this process, and unlinked as
 * soon as it is open: the descriptor keeps it, and the system frees its disk space when `close`
 * runs or the process ends however it ends (a throw, Ctrl-C or SIGTERM included), so a build
 * leaves no gigabyte behind.
 */
export const doubleFile = (name: string): DoubleFile => {
  const path = join(tmpdir(), `gta-lunigiana-${name}-${process.pid}.f64`)
  const fd = openSync(path, "w+")
  rmSync(path, { force: true })
  /** Which runs of the file have a double written in them. */
  let written = new Uint8Array(1 << 16)
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    closeSync(fd)
  }
  /** Reads into `view` from byte `at` until it is full or the file ends: the bytes read. */
  const readInto = (view: Buffer, at: number): number => {
    let done = 0
    while (done < view.length) {
      const got = readSync(fd, view, done, view.length - done, at + done)
      if (got === 0) break
      done += got
    }
    return done
  }
  return {
    write: (n, values) => {
      const view = bytesOf(values)
      if (view.length === 0) return
      const last = Math.floor((n * DOUBLE + view.length - 1) / RUN)
      if (last >= written.length) {
        const grown = new Uint8Array(Math.max(last + 1, 2 * written.length))
        grown.set(written)
        written = grown
      }
      written.fill(1, Math.floor((n * DOUBLE) / RUN), last + 1)
      for (let done = 0; done < view.length;)
        done += writeSync(fd, view, done, view.length - done, n * DOUBLE + done)
    },
    read: (n, into) => {
      const view = bytesOf(into)
      view.fill(0, readInto(view, n * DOUBLE))
    },
    whole: (length) => {
      const out = new Float64Array(length),
        all = bytesOf(out)
      // Each run of written runs is read in one go.
      for (let r = 0; r < written.length && r * RUN < all.length;) {
        if (written[r] === 0) {
          r++
          continue
        }
        let end = r
        while (end < written.length && written[end] === 1) end++
        const from = r * RUN
        readInto(all.subarray(from, Math.min(all.length, end * RUN)), from)
        r = end
      }
      return out
    },
    close,
  }
}
