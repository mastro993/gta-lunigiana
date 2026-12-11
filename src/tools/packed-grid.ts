// The finished terrain grid held deflated while the catchments run (docs/standards/map.md, "build
// memory"): a phase's values that a later phase reads go to the next one deflated.
import { deflateSync, inflateSync } from "node:zlib"

/** Heights deflated at a time: 4 million, 8 MB. */
const CHUNK = 1 << 22

/** A grid's heights (decimetres, row-major) deflated in chunks, each node's step from the one before it. */
export interface PackedGrid {
  readonly length: number
  readonly chunks: ReadonlyArray<Buffer>
}

/**
 * `dm` deflated: each height as its step from the one before (a wrapping Int16, so the terrain's
 * long smooth runs are bytes of small numbers), a chunk at a time. Lunigiana's 123 million nodes,
 * 246 MB, take about a tenth.
 */
export const packGrid = (dm: Int16Array): PackedGrid => {
  const chunks: Array<Buffer> = []
  const steps = new Int16Array(Math.min(CHUNK, dm.length))
  for (let n = 0, prev = 0; n < dm.length; n += CHUNK) {
    const end = Math.min(dm.length, n + CHUNK)
    for (let k = n; k < end; k++) {
      steps[k - n] = ((dm[k]! - prev) << 16) >> 16
      prev = dm[k]!
    }
    chunks.push(deflateSync(Buffer.from(steps.buffer, 0, 2 * (end - n)), { level: 1 }))
  }
  return { length: dm.length, chunks }
}

/** The heights `packGrid` packed, in a new array. */
export const unpackGrid = ({ length, chunks }: PackedGrid): Int16Array => {
  const dm = new Int16Array(length)
  for (let c = 0, prev = 0; c < chunks.length; c++) {
    const raw = inflateSync(chunks[c]!)
    const steps = new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2)
    for (let k = 0, n = c * CHUNK; k < steps.length; k++, n++) {
      prev = ((prev + steps[k]!) << 16) >> 16
      dm[n] = prev
    }
  }
  return dm
}
