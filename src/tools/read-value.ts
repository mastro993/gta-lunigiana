// What one process of the build wrote with V8's serializer, as another reads it back and works on it
// (cut-files.ts, programs.ts, finish-map.ts).
import { deserialize } from "node:v8"

/** Whether `list` holds numbers alone (a gap reads as undefined, no number). */
const isNumbers = (list: ReadonlyArray<unknown>): list is ReadonlyArray<number> => {
  for (const v of list) if (typeof v !== "number") return false
  return list.length > 0
}

/** `value` with each list of numbers in it, however deep, an array of plain doubles. */
const unboxed = (value: unknown): unknown => {
  if (typeof value !== "object" || value === null || ArrayBuffer.isView(value)) return value
  if (!Array.isArray(value)) {
    const fields = value as Record<string, unknown>
    for (const key of Object.keys(fields)) fields[key] = unboxed(fields[key])
    return value
  }
  const list: Array<unknown> = value
  if (!isNumbers(list)) {
    for (let k = 0; k < list.length; k++) if (k in list) list[k] = unboxed(list[k])
    return list
  }
  const plain: Array<number> = []
  for (const v of list) plain.push(v)
  // A copy, which has none of the spare room that pushing leaves.
  return plain.slice()
}

/**
 * The value serialized in `bytes`, each list of numbers in it an array of plain doubles. `deserialize`
 * gives such a list as one of objects, each number a box of its own beside its slot: 24 bytes a number,
 * not 8, and as many objects for every full collection to mark. Lunigiana's whole vectors held 399 MB
 * so, and a collection of them took 0.27 CPU-s; as plain doubles they hold 190 MB and take 0.09. A
 * list two values share comes back as two; an object stays one.
 */
export const readValue = (bytes: Uint8Array): unknown => unboxed(deserialize(bytes))
