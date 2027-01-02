// A list of numbers that grows without a pushed array's waste, for the lists the build fills with
// tens of millions of values (the collision walls: docs/standards/map.md, "build memory").
import { release } from "./collect.ts"

/** Numbers a chunk holds: 4 MB. */
const CHUNK = 1 << 19

/**
 * A growing list of numbers kept in `Float64Array` chunks. A pushed JS array keeps the room its last
 * growth left (up to half its length again) and copying it into a typed array holds both, so the
 * walls' 30 million values took 0.45 GB of heap and then 0.24 GB more beside it; this holds the
 * values and at most one chunk of room, and `toFloat64Array` gives them in an array of exactly their
 * length.
 */
export class FloatList {
  private chunks: Array<Float64Array<ArrayBuffer>> = []
  private filled = CHUNK

  /** How many numbers the list holds. */
  get length(): number {
    return this.chunks.length === 0 ? 0 : (this.chunks.length - 1) * CHUNK + this.filled
  }

  /** Appends `values`. */
  push(...values: Array<number>): number {
    for (const v of values) {
      if (this.filled === CHUNK) {
        this.chunks.push(new Float64Array(CHUNK))
        this.filled = 0
      }
      this.chunks.at(-1)![this.filled++] = v
    }
    return this.length
  }

  /**
   * The numbers in an array of exactly their length; the list is empty after it. Each chunk gives its
   * memory back once copied: left to a collection, Lunigiana's walls stood in memory twice, 240 MB
   * each.
   */
  toFloat64Array(): Float64Array {
    const out = new Float64Array(this.length)
    this.chunks.forEach((chunk, c) => {
      out.set(c === this.chunks.length - 1 ? chunk.subarray(0, this.filled) : chunk, c * CHUNK)
      release(chunk)
    })
    this.chunks = []
    this.filled = CHUNK
    return out
  }
}
