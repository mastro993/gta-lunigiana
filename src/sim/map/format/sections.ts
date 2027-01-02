/**
 * What every map file shares (docs/map.md, "Map files"): gzip of one JSON line, a newline, then
 * the sections of its layout in order. A section holds n integers as the zigzag-coded difference
 * from the value `stride` places back (from 0 for the first `stride`), split into byte planes: the
 * low byte of every value, then the next byte of every value. Neighbours differ little and like
 * bytes sit together, which is what gzip compresses best.
 *
 * A layout declares each section once, with its width, stride, count and transform both ways, and
 * `encodeFile` and `decodeFile` walk it in the same order, so the encoder and the decoder cannot
 * disagree on where a section lies (`./global-file.ts`, `./tile-file.ts`). Everything here runs in
 * the browser too: the build encodes with the same module the game decodes with.
 *
 * @module map/format/sections
 */

/** The map files' format version (`MonzoneMap.version`): 3 cut the dense layers into tiles and baked the tables built from them, 4 the vectors, 5 gave the walls their levels, 6 moved the graph, the lanes and the residents off the global file's line and gave the lines their run-outs, 7 moved the parked spots, the farms, their centres and the lamps off it and the tiles' vector coordinates off theirs, 8 dropped the parked rests, the residents and the farms' centres from the global file (the game works them out where it reads them) and put the farms and the lamps in the tiles that hold them, 9 named the lanes' counts and the parked flags' bits by lane class, not by model, 10 stored each tree of a tile as its offset from its guess (`./tree-guess.ts`), 11 gave each tree its height and crown from the canopy in place of a scale (`treeSize` in `../kinds.ts`), 12 added the van's lane class: its lanes and its parked level bit, 13 the tractor's lane class (its lanes; it never parks), 14 the bus's lane class (its lanes; it never parks) and the bus stops, 15 gave each building its type, sign, shared walls, front and annex link in place of its kind, style, ruin flag and tint, 16 gave the tiles their woods' forest types, 17 put each tile's walls in one list, each wall with a byte of what it stops, in place of a list for walkers, one for vehicles and one for the shore, 18 stored each wall that is an edge of a building or a barrier as its step along the tile's edges (`./wall-edges.ts`). */
export const MAP_VERSION = 18

/**
 * One section of a layout, in a file whose line is `L`: packed from an `E`, decoded as a `D`. Both
 * transforms take and give whole arrays (a tile's heightmap is 251,001 values), never a value at a
 * time.
 */
export interface Section<E, L, D> {
  /** What an error calls it, after the file's prefix ("walls"). */
  readonly label: string
  /** Bytes per value. */
  readonly bytes: 1 | 2 | 4
  /** How many values back each value is coded from, or how the line says; `null`: each value itself. */
  readonly stride: number | null | ((line: L) => number)
  /** How many integers it holds, from the line. */
  readonly count: (line: L) => number
  /** Its integers, from what the file is packed from; a value that does not fit throws, naming `what`. */
  readonly encode: (from: E, line: L, what: string) => ArrayLike<number>
  /** Its value, from its integers. */
  readonly decode: (values: Int32Array, line: L) => D
}

/** A kind of map file's sections, by name, in file order: the keys' order. */
export type Layout<E, L> = Readonly<Record<string, Section<E, L, unknown>>>

/** What `decodeFile` gives for each section of a layout. */
type Decoded<S> = {
  readonly [K in keyof S]: S[K] extends Section<never, never, infer D> ? D : never
}

/** One past the largest zigzag delta that fits in 1, 2 or 4 bytes. */
const BYTES_LIMIT = { 1: 0x100, 2: 0x1_0000, 4: 0x1_0000_0000 } as const

/** `values` as `size` byte planes of zigzag deltas from the value `stride` back (`Infinity`: each value itself), each an int32 whose delta fits. */
const pack = (values: ArrayLike<number>, size: 1 | 2 | 4, stride: number, what: string) => {
  const n = values.length,
    out = new Uint8Array(n * size)
  for (let k = 0; k < n; k++) {
    const v = values[k]!,
      d = v - (k >= stride ? values[k - stride]! : 0),
      z = d < 0 ? -2 * d - 1 : 2 * d
    if ((v | 0) !== v) throw new Error(`${what}: ${v} at ${k} is not an int32`)
    if (z >= BYTES_LIMIT[size])
      throw new Error(
        `${what}: ${v} at ${k} is ${d} from the value ${stride} back, too far for ${size} bytes`,
      )
    for (let p = 0; p < size; p++) out[p * n + k] = (z >>> (8 * p)) & 255
  }
  return out
}

/** The `n` integers of the section at byte `at`: `size` byte planes of zigzag deltas from the value `stride` back (`Infinity`: each value itself). */
const unpack = (
  file: Uint8Array,
  at: number,
  n: number,
  size: 1 | 2 | 4,
  stride: number,
): Int32Array => {
  const out = new Int32Array(n),
    at1 = at + n,
    at2 = at1 + n,
    at3 = at2 + n
  let z = 0
  // A loop for each width, its planes read together: twice as fast as one loop over any width's planes.
  if (size === 1)
    for (let k = 0; k < n; k++) {
      z = file[at + k]!
      out[k] = (z >>> 1) ^ -(z & 1)
    }
  else if (size === 2)
    for (let k = 0; k < n; k++) {
      z = file[at + k]! | (file[at1 + k]! << 8)
      out[k] = (z >>> 1) ^ -(z & 1)
    }
  else
    for (let k = 0; k < n; k++) {
      z = file[at + k]! | (file[at1 + k]! << 8) | (file[at2 + k]! << 16) | (file[at3 + k]! << 24)
      out[k] = (z >>> 1) ^ -(z & 1)
    }
  for (let k = stride; k < n; k++) out[k] = out[k]! + out[k - stride]!
  return out
}

/** A section's stride in a file with `line`. */
const strideOf = <L>(section: Section<never, L, unknown>, line: L): number =>
  section.stride === null
    ? Infinity
    : typeof section.stride === "number"
      ? section.stride
      : section.stride(line)

const utf8 = new TextEncoder()
const text = new TextDecoder()

/** `parts` one after another. */
const concat = (parts: ReadonlyArray<Uint8Array>): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/**
 * The file (before gzip) of `line` and the sections of `layout` packed from `from`, and the bytes of
 * the line (`json`) and of each section. A section whose integers are not as many as its count throws (two
 * sections that share a count, a wall's step and its id, must agree), and so does a value that
 * does not fit; `prefix` opens each error ("tile 0_0 "). `before`: the bytes of sections packed already,
 * which stand between the line and these.
 */
export const encodeFile = <E, L>(
  layout: Layout<E, L>,
  line: L,
  from: E,
  prefix: string,
  before: Uint8Array = new Uint8Array(0),
): { readonly file: Uint8Array; readonly sizes: Readonly<Record<string, number>> } => {
  const json = utf8.encode(`${JSON.stringify(line)}\n`),
    sections = Object.values(layout).map((section) => {
      const what = `${prefix}${section.label}`,
        values = section.encode(from, line, what),
        n = section.count(line)
      if (values.length !== n)
        throw new Error(`${what}: ${values.length} values where the file holds ${n}`)
      return pack(values, section.bytes, strideOf(section, line), what)
    })
  return {
    file: concat([json, before, ...sections]),
    sizes: sizesOf(layout, line, json.length),
  }
}

/** The bytes of a file's line, `json`, and of each section of `layout` after it, by what the line says they hold. */
export const sizesOf = <L>(
  layout: Layout<never, L>,
  line: L,
  json: number,
): Readonly<Record<string, number>> => ({
  json,
  ...Object.fromEntries(
    Object.entries(layout).map(([name, { count, bytes }]) => [name, count(line) * bytes]),
  ),
})

/** A file's JSON line, which must be of today's version (`what` names the file in the error), and the byte its sections start at. */
export const lineAt = (
  file: Uint8Array,
  what: string,
): { readonly line: unknown; readonly at: number } => {
  const end = file.indexOf(10) // JSON.stringify escapes every newline inside strings
  const line: unknown = JSON.parse(text.decode(file.subarray(0, end)))
  const version = (line as { readonly version?: unknown }).version
  if (version !== MAP_VERSION)
    throw new Error(
      `map: ${what} is version ${String(version)}, this decoder reads ${MAP_VERSION}; run pnpm map`,
    )
  return { line, at: end + 1 }
}

/** The value of `section`, which starts at byte `at` of `file`; one past the file's end throws, naming `what`. */
const sectionAt = <L, D>(
  file: Uint8Array,
  section: Section<never, L, D>,
  line: L,
  at: number,
  what: string,
): D => {
  const n = section.count(line),
    end = at + n * section.bytes
  // a byte past the end would read as 0
  if (end > file.length)
    throw new Error(
      `map: ${what} ends at byte ${file.length}, inside its ${section.label} (to byte ${end})`,
    )
  return section.decode(unpack(file, at, n, section.bytes, strideOf(section, line)), line)
}

/** The result of `steps` run to its end, with no pause between them. */
export const finished = <T>(steps: Generator<unknown, T>): T => {
  for (;;) {
    const next = steps.next()
    if (next.done === true) return next.value
  }
}

/**
 * A file's JSON line, of type `L`, and the value of each section of `layout`, which must end with the file. Yields after the line
 * and after each section, so that a host that must not hold its thread for the whole file (the browser's start-up) can pause
 * between them. `read` is the file's line already read (`lineAt`), for a host that needed it before.
 */
export function* decodeFileSteps<L, S extends Layout<never, L>>(
  file: Uint8Array,
  layout: S,
  what: string,
  read: { readonly line: unknown; readonly at: number } = lineAt(file, what),
): Generator<void, { readonly line: L; readonly values: Decoded<S> }> {
  const line = read.line as L,
    values: Record<string, unknown> = {}
  let at = read.at
  yield
  for (const [name, section] of Object.entries(layout)) {
    values[name] = sectionAt(file, section, line, at, what)
    at += section.count(line) * section.bytes
    yield
  }
  if (at !== file.length)
    throw new Error(
      `map: ${what}'s sections end at byte ${at} of ${file.length}; the file and this decoder disagree`,
    )
  return { line, values: values as Decoded<S> }
}

/** `decodeFileSteps` run to its end. */
export const decodeFile = <L, S extends Layout<never, L>>(
  file: Uint8Array,
  layout: S,
  what: string,
): { readonly line: L; readonly values: Decoded<S> } =>
  finished(decodeFileSteps<L, S>(file, layout, what))

/** A file's JSON line, of type `L`, and `section`, which decodes the section of `layout` it is asked for and leaves the others unread. */
export const openFile = <L, S extends Layout<never, L>>(
  file: Uint8Array,
  layout: S,
  what: string,
): {
  readonly line: L
  readonly section: <K extends keyof S & string>(name: K) => Decoded<S>[K]
} => {
  const read = lineAt(file, what),
    line = read.line as L
  return {
    line,
    section: (name) => {
      let at = read.at
      for (const [before, { count, bytes }] of Object.entries(layout)) {
        if (before === name) break
        at += count(line) * bytes
      }
      return sectionAt(file, layout[name]!, line, at, what) as Decoded<S>[typeof name]
    },
  }
}

/**
 * `file` with its JSON line's keys set to `patch`'s (in place, so the key order stays), the sections
 * after it unchanged: what packing it with those values gives.
 */
export const relined = (file: Uint8Array, patch: object): Uint8Array => {
  const end = file.indexOf(10)
  const line = JSON.parse(text.decode(file.subarray(0, end))) as Record<string, unknown>
  return concat([utf8.encode(JSON.stringify({ ...line, ...patch })), file.subarray(end)])
}

/** Integer decimetres (int16: the game keeps them in an `Int16Array`) in rows of `cols`, as a section packs them: each row's first value itself, the rest the difference from the one before. */
export const rowDeltas = (dm: ArrayLike<number>, cols: number, what: string): Array<number> =>
  Array.from(dm, (v, k) => {
    if (v < -32768 || v > 32767) throw new Error(`${what}: ${v} at ${k} does not fit int16`)
    return k % cols === 0 ? v : v - dm[k - 1]!
  })

/** Decimetres from `rowDeltas`' rows of `cols`. */
export const fromRowDeltas = (deltas: Int32Array, cols: number): Int16Array => {
  const out = new Int16Array(deltas.length)
  for (let k = 0; k < out.length; k++)
    out[k] = k % cols === 0 ? deltas[k]! : out[k - 1]! + deltas[k]!
  return out
}

/** Whole numbers of 1/`scale` (`unit`: decimetres for 10, milliradians for 1000) as those integers; a value off that grid throws. */
export const onGrid = (
  values: ArrayLike<number>,
  scale: number,
  unit: string,
  what: string,
): Array<number> =>
  Array.from(values, (v, k) => {
    const n = Math.round(v * scale)
    if (n / scale !== v) throw new Error(`${what}: ${v} at ${k} is not a whole number of ${unit}`)
    return n
  })

/** `onGrid`'s integers back as a plain array: each over `scale`, the double JSON gives for the number. */
export const offGrid = (values: Int32Array, scale: number): Array<number> => {
  const out: Array<number> = []
  for (let k = 0; k < values.length; k++) out.push(values[k]! / scale)
  return out.slice()
}
