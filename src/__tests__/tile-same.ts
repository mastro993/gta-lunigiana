import assert from "node:assert/strict"

import { decodeTile, type TileData } from "../sim/map/format/tile-file.ts"
import { assembled, split } from "../tile-parts.ts"

/** `value`'s typed arrays by where they lie in it, each its type and its bytes (so -0, NaN and the type count). */
const arraysOf = (value: object, at = ""): Array<readonly [string, string, Buffer]> =>
  Object.entries(value).flatMap(([key, v]: [string, unknown]) =>
    ArrayBuffer.isView(v)
      ? [[`${at}${key}`, v.constructor.name, Buffer.from(v.buffer, v.byteOffset, v.byteLength)]]
      : v !== null && typeof v === "object" && !Array.isArray(v) && key !== "vectors"
        ? arraysOf(v, `${at}${key}.`)
        : [],
  )

/** The rest of a tile as text: every number round-trips, and the keys show their order. */
const text = (tile: TileData): string =>
  JSON.stringify(tile, (_, v: unknown) => (ArrayBuffer.isView(v) ? "bytes" : v))

/** The tile of `file` through the worker's way: split, posted (cloned, its arrays transferred) and put together again. */
export const throughParts = (file: Uint8Array): TileData => {
  const { parts, transfer } = split(file)
  const steps = assembled(structuredClone(parts, { transfer: [...transfer] as ArrayBuffer[] }))
  for (;;) {
    const step = steps.next()
    if (step.done === true) return step.value
  }
}

/** Asserts that the tile of `file` put together from its parts is `decodeTile`'s: every value to the bit, every key in its order. */
export const checkSame = (file: Uint8Array, name: string): void => {
  const today = decodeTile(file),
    parts = throughParts(file)
  const a = arraysOf(today),
    b = arraysOf(parts)
  assert.equal(b.length, 12, `${name}: its typed arrays`)
  assert.deepEqual(
    b.map(([at, type]) => `${at} ${type}`),
    a.map(([at, type]) => `${at} ${type}`),
    name,
  )
  for (const [k, [at, , bytes]] of a.entries())
    assert.ok(bytes.equals(b[k]![2]), `${name}: ${at} differs`)
  assert.ok(text(today) === text(parts), `${name}: its keys, vectors, farms or lamps differ`)
}
