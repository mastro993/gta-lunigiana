import { writeFile } from "node:fs/promises"
import { promisify } from "node:util"
import { gzip, type ZlibOptions } from "node:zlib"

import { release } from "./collect.ts"

/**
 * Files gzipped at once: twice libuv's threads (4 unless UV_THREADPOOL_SIZE says), so each has the
 * next file ready, and few enough that the copies in flight stay a handful of tiles.
 */
const IN_FLIGHT = 2 * Number(process.env["UV_THREADPOOL_SIZE"] ?? 4)

const gzipAsync = promisify(gzip)

/**
 * Gzips each of `files` as `how` says on libuv's threads, `IN_FLIGHT` at a time, pulling the next
 * from the iterable only when one is done, and writes it to its path; resolves to each one's
 * gzipped size, in order. The bytes are those gzipSync writes: only the wall clock changes. A file's
 * bytes are its to keep: they are gone once gzipped (`release`).
 */
export const writeGzipped = async (
  files: Iterable<readonly [string, Uint8Array]>,
  how: ZlibOptions,
): Promise<Array<number>> => {
  const sizes: Array<number> = [],
    next = files[Symbol.iterator]()
  let count = 0
  const lane = async () => {
    for (let r = next.next(); r.done !== true; r = next.next()) {
      const k = count++,
        [file, data] = r.value
      const gz = await gzipAsync(data, how)
      release(data)
      await writeFile(file, gz)
      sizes[k] = gz.length
    }
  }
  await Promise.all(Array.from({ length: IN_FLIGHT }, lane))
  return sizes
}
