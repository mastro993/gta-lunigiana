/**
 * The scaffolding that tyre smoke, engine flames and blasts share: live pieces packed at the front
 * of one InstancedMesh, each with its floats in one array, tinted per instance. A piece that goes
 * leaves its slot to the last one, and an empty pool uploads nothing. A full pool takes no new
 * piece, or, told where each piece's birth sits in its floats, lets the oldest give way to it.
 * Host state for the page's life.
 *
 * @module render/pool
 */
import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
} from "three"

/** Live pieces packed at the front of one InstancedMesh, `stride` floats each, tinted per instance; uploads only while any is drawn. */
export class Pool {
  readonly mesh: InstancedMesh
  /** Each live piece's floats, `stride` a piece, in the order of the mesh's instances. */
  readonly data: Float32Array
  private readonly stride: number
  private readonly max: number
  /** Where each piece's birth (sim s) sits in its floats, when the oldest gives way to a new piece in a full pool. */
  private readonly born: number | undefined
  /** Whether any piece was drawn last frame (an empty pool uploads nothing). */
  private drawn = false

  constructor(
    shape: BufferGeometry,
    material: Material,
    max: number,
    stride: number,
    order = 0,
    born?: number,
  ) {
    this.stride = stride
    this.max = max
    this.born = born
    this.data = new Float32Array(max * stride)
    this.mesh = new InstancedMesh(shape, material, max)
    this.mesh.count = 0
    this.mesh.renderOrder = order
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(
      DynamicDrawUsage,
    )
    this.mesh.frustumCulled = false // spread over the whole map, and the bounds would change every frame
  }

  /** Nothing live now and nothing drawn last frame: nothing to move or upload. */
  get idle(): boolean {
    return this.mesh.count === 0 && !this.drawn
  }

  /** Whether a new piece would find no slot: every slot is live and none gives way. */
  get full(): boolean {
    return this.born === undefined && this.mesh.count >= this.max
  }

  /** The slot of a new piece: a free one, else the oldest piece's when it gives way, else -1. */
  take(): number {
    if (this.mesh.count < this.max) return this.mesh.count++
    const at = this.born
    if (at === undefined) return -1
    let oldest = 0
    for (let i = 1; i < this.max; i++)
      if (this.data[i * this.stride + at]! < this.data[oldest * this.stride + at]!) oldest = i
    return oldest
  }

  /** Makes room for `n` new pieces at once, letting the oldest go: one pass over the pool, where `take` looks through it for each. */
  makeRoom(n: number): void {
    const at = this.born,
      over = this.mesh.count + n - this.max
    if (at === undefined || over <= 0) return
    const births = Float32Array.from(
      { length: this.mesh.count },
      (_, i) => this.data[i * this.stride + at]!,
    ).sort()
    const gone = births.subarray(0, over),
      last = gone.at(-1)!
    // Of those born with the last to go, only as many as it takes.
    let ties = gone.reduce((sum, birth) => sum + (birth === last ? 1 : 0), 0)
    for (let i = 0; i < this.mesh.count;) {
      const birth = this.data[i * this.stride + at]!
      if (birth < last || (birth === last && ties-- > 0)) this.drop(i)
      else i++
    }
  }

  /** Lets piece `i` go, moving the last piece's floats and colour into its slot; returns the last piece's old slot. */
  drop(i: number): number {
    const last = --this.mesh.count,
      s = this.stride
    this.data.copyWithin(i * s, last * s, (last + 1) * s)
    this.mesh.instanceColor!.array.copyWithin(i * 3, last * 3, last * 3 + 3)
    return last
  }

  /** Lets every piece go. */
  clear(): void {
    this.mesh.count = 0
  }

  /** Uploads this frame's matrices and colours, and notes whether any piece is drawn. */
  upload(): void {
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
    this.drawn = this.mesh.count > 0
  }
}
