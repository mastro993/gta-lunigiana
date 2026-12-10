// Typed arrays whose memory goes back to the system the moment they are collected.
//
// macOS's allocator keeps freed blocks resident: it caches the last 64 or so of 1 MB or more (up to
// about 0.7 GB in all on a machine with 32 GB of RAM or more), and node's typed arrays are its
// blocks, so a stage's big arrays were still resident through the stages after them: the DTM and its
// source codes (0.75 GB) through the profiles, the uncarved grid (0.4 GB) through the world phase,
// where the build peaks. WebAssembly memories are mapped pages of their own, which V8 unmaps when
// the array over them is collected, and at the speed of a typed array's own.

/** The size from which the allocator caches a freed block, bytes. */
const CACHED = 1 << 20

/** The typed arrays `unmapped` makes. */
type Typed = Int16Array | Int8Array | Uint8Array | Int32Array | Float64Array

/** A zeroed `Type` array of `length` elements over memory of its own (`WebAssembly.Memory`), a whole number of 64 KiB pages long: never one whose `buffer` is read whole. */
export const unmapped = <T extends Typed>(
  Type: {
    new (buffer: ArrayBuffer, byteOffset: number, length: number): T
    BYTES_PER_ELEMENT: number
  },
  length: number,
): T => {
  const bytes = length * Type.BYTES_PER_ELEMENT
  if (bytes < CACHED) return new Type(new ArrayBuffer(bytes), 0, length)
  return new Type(new WebAssembly.Memory({ initial: Math.ceil(bytes / 65_536) }).buffer, 0, length)
}
