/**
 * The baked tables the files carry field by field (docs/map.md, "The global file", "A tile"): the
 * global file's parked spots, and the tiles' farms and lamps. Here each field has its place in the
 * sections (`PARKED_FIELDS`, `FARM_FLAGS`, `LAMP_WORDS`, `LAMP_KINDS`), a double that is no whole
 * number of a unit (a lamp's numbers) travels as its two int32 words (`toWords`, `fromWords`), and
 * the tables are built back from their sections as `JSON.parse` built them. `PLACED` lays out the
 * five sections a tile file ends with (its farms and lamps); `GLOBAL_LAYOUT` in `./global-file.ts`
 * and `TILE_LAYOUT` in `./tile-file.ts` lay out the rest of their files' sections.
 *
 * @module map/format/baked-tables
 */
import { PARKABLE_CLASSES, type ParkableClass } from "../../vehicles.ts"
import type { FarmEntry, Lamp, ParkedSpot } from "../index.ts"
import type { Layout } from "./sections.ts"

/** A parked spot's flag where a truck fits: past the parkable classes' bits, under the 128 a zigzag-coded byte holds. */
const TRUCK = 1 << 6

/** Each parked spot's field's section: a field added to `ParkedSpot` fails to compile until it has its place in the file, and a spot with a key not here throws. */
export const PARKED_FIELDS = {
  x: "xy",
  y: "xy",
  angle: "angles",
  level: "flags",
  truck: "flags",
} as const satisfies Record<keyof ParkedSpot, string>

/** A farm's flags: a field added to `FarmEntry` fails to compile until it has its place in the file. */
const FARM_FLAGS = { rural: 1, pen: 2 } as const satisfies Record<
  Exclude<keyof FarmEntry, "building">,
  number
>

/** Each lamp number's place in the lamps' words: a field added to `Lamp` fails to compile until it has its place in the file. */
const LAMP_WORDS = { x: 0, y: 1, z: 2, nx: 3, ny: 4 } as const satisfies Record<
  Exclude<keyof Lamp, "kind">,
  number
>

/** The lamps' numbers. */
const LAMP_FIELDS = Object.keys(LAMP_WORDS) as Array<keyof typeof LAMP_WORDS>

/** A lamp's kind as its index here. */
const LAMP_KINDS = ["wall", "pole"] as const satisfies ReadonlyArray<Lamp["kind"]>

/** Doubles as int32 words, big-endian: every value's high word, then every value's low word (−0 as 0, as JSON wrote it); a value not finite throws. */
export const toWords = (values: ArrayLike<number>, what: string): Int32Array => {
  const n = values.length,
    out = new Int32Array(2 * n),
    view = new DataView(new ArrayBuffer(8))
  for (let k = 0; k < n; k++) {
    const v = values[k]!
    if (!Number.isFinite(v)) throw new Error(`${what}: ${v} at ${k} is not finite`)
    view.setFloat64(0, v === 0 ? 0 : v)
    out[k] = view.getInt32(0)
    out[n + k] = view.getInt32(4)
  }
  return out
}

/** `toWords`' doubles back, to the bit, as a plain array of their length, as `JSON.parse` gives (a pushed one keeps up to half its length again spare). */
const fromWords = (words: Int32Array): Array<number> => {
  const n = words.length / 2,
    out: Array<number> = [],
    view = new DataView(new ArrayBuffer(8))
  for (let k = 0; k < n; k++) {
    view.setInt32(0, words[k]!)
    view.setInt32(4, words[n + k]!)
    out.push(view.getFloat64(0))
  }
  return out.slice()
}

/**
 * Each parked spot's flags byte: its `level` bits moved from `PARKABLE_CLASSES`' order into
 * `classes`' (bit k for the k-th), `TRUCK` where a truck fits; a level class not in `classes`
 * throws, and so do more parkable classes than the bits under `TRUCK`.
 */
export const flagsOf = (
  parked: ReadonlyArray<ParkedSpot>,
  classes: ReadonlyArray<ParkableClass>,
  what: string,
): Array<number> => {
  if (1 << classes.length > TRUCK)
    throw new Error(`${what}: ${classes.length} parkable classes, past the bits under the truck's`)
  const own = PARKABLE_CLASSES.map((c) => classes.indexOf(c))
  return parked.map((s, k) => {
    let bits = s.truck === true ? TRUCK : 0
    for (let c = 0; c < own.length; c++) {
      if ((s.level & (1 << c)) === 0) continue
      if (own[c]! < 0)
        throw new Error(
          `${what}: spot ${k} stands ${PARKABLE_CLASSES[c]} level, which the file has no bit for`,
        )
      bits |= 1 << own[c]!
    }
    if (s.level >> PARKABLE_CLASSES.length !== 0)
      throw new Error(`${what}: spot ${k}'s level ${s.level} has a bit beyond the parkable classes`)
    return bits
  })
}

// The tables are built as `JSON.parse` built them: arrays of their length (`Array.from`: a pushed
// one keeps up to half its length again spare), each entry a literal of its keys.

/** The parked spots from their sections, each as the build bakes it: `{ x, y, angle, level, truck? }`, its flags' bits (in the line's order of the parkable classes) moved onto `PARKABLE_CLASSES`'. */
export const parkedOf = (
  xy: Int32Array,
  angles: Int32Array,
  flags: Int32Array,
  classes: ReadonlyArray<ParkableClass>,
): Array<ParkedSpot> => {
  const own = classes.map((c) => PARKABLE_CLASSES.indexOf(c))
  classes.forEach((c, k) => {
    if (own[k]! < 0)
      throw new Error(`map: the global file's flags name ${c}, which is no parkable class`)
  })
  return Array.from({ length: angles.length }, (_, k) => {
    let level = 0
    for (let c = 0; c < classes.length; c++) if ((flags[k]! & (1 << c)) !== 0) level |= 1 << own[c]!
    const x = xy[2 * k]! / 10,
      y = xy[2 * k + 1]! / 10,
      angle = angles[k]! / 1000
    return (flags[k]! & TRUCK) === 0 ? { x, y, angle, level } : { x, y, angle, level, truck: true }
  })
}

/** The farms from their sections: `{ building, rural, pen }`. */
export const farmsOf = (buildings: Int32Array, flags: Int32Array): Array<FarmEntry> =>
  Array.from({ length: buildings.length }, (_, k) => ({
    building: buildings[k]!,
    rural: (flags[k]! & FARM_FLAGS.rural) !== 0,
    pen: (flags[k]! & FARM_FLAGS.pen) !== 0,
  }))

/** The lamps from their sections, in the key order the bake gives them (`bakeLamps`: `{ x, y, nx, ny, kind, z }`). */
export const lampsOf = (values: Array<number>, kinds: Int32Array): Array<Lamp> => {
  const n = kinds.length,
    at = (field: keyof typeof LAMP_WORDS, k: number) => values[LAMP_WORDS[field] * n + k]!
  return Array.from({ length: n }, (_, k) => ({
    x: at("x", k),
    y: at("y", k),
    nx: at("nx", k),
    ny: at("ny", k),
    kind: LAMP_KINDS[kinds[k]!]!,
    z: at("z", k),
  }))
}

/** What `PLACED` packs: a tile's farms, and its lamps with each one's index in the whole map's list. */
export interface Placed {
  readonly farms: ReadonlyArray<FarmEntry>
  readonly lamps: { readonly ids: ReadonlyArray<number>; readonly items: ReadonlyArray<Lamp> }
}

/** What a tile file's line says of `PLACED`: how many farms and lamps its sections hold. */
export interface PlacedCounts {
  readonly farms: number
  readonly lamps: number
}

/**
 * The sections a tile file ends with (`TILE_LAYOUT` in `./tile-file.ts`), which the bakes complete (`relineTile`): each farm's building
 * (its index in the whole map's list of buildings: they ascend with the farms), each farm's flags,
 * each lamp's id (its index in the whole map's list of lamps), its kind and its numbers. A tile
 * holds the farms whose centre and the lamps whose point it holds.
 */
export const PLACED = {
  farmBuildings: {
    label: "farm buildings",
    bytes: 4,
    stride: 1,
    count: (line) => line.farms,
    encode: (tile) => tile.farms.map((f) => f.building),
    decode: (buildings) => buildings,
  },
  /** Each farm's `FARM_FLAGS`: 1 where it is rural, 2 where pigs are kept by it. */
  farmFlags: {
    label: "farm flags",
    bytes: 1,
    stride: null,
    count: (line) => line.farms,
    encode: (tile) =>
      tile.farms.map((f) => (f.rural ? FARM_FLAGS.rural : 0) | (f.pen ? FARM_FLAGS.pen : 0)),
    decode: (flags) => flags,
  },
  lampIds: {
    label: "lamp ids",
    bytes: 4,
    stride: 1,
    count: (line) => line.lamps,
    encode: (tile) => tile.lamps.ids,
    decode: (ids) => ids,
  },
  /** Each lamp's kind, its index in `LAMP_KINDS`. */
  lampKinds: {
    label: "lamp kinds",
    bytes: 1,
    stride: null,
    count: (line) => line.lamps,
    encode: (tile, _, what) =>
      tile.lamps.items.map(({ kind }, k) => {
        const index = LAMP_KINDS.indexOf(kind)
        if (index < 0) throw new Error(`${what}: ${kind} at ${k} is not ${LAMP_KINDS.join(" or ")}`)
        return index
      }),
    decode: (kinds) => kinds,
  },
  /** Every lamp's x, then every one's y, z, nx and ny (`LAMP_WORDS`), as `toWords`. */
  lamps: {
    label: "lamps",
    bytes: 4,
    stride: null,
    count: (line) => 2 * LAMP_FIELDS.length * line.lamps,
    encode: (tile, _, what) => {
      const n = tile.lamps.items.length,
        values = new Float64Array(LAMP_FIELDS.length * n)
      for (const field of LAMP_FIELDS)
        tile.lamps.items.forEach((lamp, k) => (values[LAMP_WORDS[field] * n + k] = lamp[field]))
      return toWords(values, what)
    },
    decode: fromWords,
  },
} satisfies Layout<Placed, PlacedCounts>
