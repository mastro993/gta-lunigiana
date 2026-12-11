/**
 * The baked tables the files carry field by field (docs/map.md, "The global file", "A tile"): the
 * global file's parked spots, and the tiles' farms and lamps. Here each field has its place in the
 * sections (`PARKED_FIELDS`, `FARM_FLAGS`, `LAMP_WORDS`, `LAMP_KINDS`), a double that is no whole
 * number of a unit (a lamp's numbers) travels as its two int32 words (`toWords`, `fromWords`), and
 * the tables are built back from their sections as `JSON.parse` built them. `GLOBAL_LAYOUT` in
 * `./global-file.ts` and `TILE_LAYOUT` in `./tile-file.ts` lay their sections out.
 *
 * @module map/format/baked-tables
 */
import { VEHICLE_MODELS, type VehicleModel } from "../../vehicles.ts"
import type { FarmEntry, Lamp, ParkedSpot } from "../index.ts"

/** A parked spot's flag where a truck fits: past the models' bits, under the 128 a zigzag-coded byte holds. */
export const TRUCK = 1 << 6

/** Each parked spot's field's section: a field added to `ParkedSpot` fails to compile until it has its place in the file, and a spot with a key not here throws. */
export const PARKED_FIELDS = {
  x: "xy",
  y: "xy",
  angle: "angles",
  level: "flags",
  truck: "flags",
} as const satisfies Record<keyof ParkedSpot, string>

/** A farm's flags: a field added to `FarmEntry` fails to compile until it has its place in the file. */
export const FARM_FLAGS = { rural: 1, pen: 2 } as const satisfies Record<
  Exclude<keyof FarmEntry, "building">,
  number
>

/** Each lamp number's place in the lamps' words: a field added to `Lamp` fails to compile until it has its place in the file. */
export const LAMP_WORDS = { x: 0, y: 1, z: 2, nx: 3, ny: 4 } as const satisfies Record<
  Exclude<keyof Lamp, "kind">,
  number
>

/** The lamps' numbers. */
export const LAMP_FIELDS = Object.keys(LAMP_WORDS) as Array<keyof typeof LAMP_WORDS>

/** A lamp's kind as its index here. */
export const LAMP_KINDS = ["wall", "pole"] as const satisfies ReadonlyArray<Lamp["kind"]>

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
export const fromWords = (words: Int32Array): Array<number> => {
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
 * Each parked spot's flags byte: its `level` bits moved from `VEHICLE_MODELS`' order into `models`'
 * (bit k for the k-th), `TRUCK` where a truck fits; a level model not in `models` throws.
 */
export const flagsOf = (
  parked: ReadonlyArray<ParkedSpot>,
  models: ReadonlyArray<VehicleModel>,
  what: string,
): Array<number> => {
  if (1 << models.length > TRUCK)
    throw new Error(`${what}: ${models.length} models, past the bits under the truck's`)
  const own = VEHICLE_MODELS.map((m) => models.indexOf(m))
  return parked.map((s, k) => {
    let bits = s.truck === true ? TRUCK : 0
    for (let m = 0; m < own.length; m++) {
      if ((s.level & (1 << m)) === 0) continue
      if (own[m]! < 0)
        throw new Error(
          `${what}: spot ${k} stands ${VEHICLE_MODELS[m]} level, which the file has no bit for`,
        )
      bits |= 1 << own[m]!
    }
    if (s.level >> VEHICLE_MODELS.length !== 0)
      throw new Error(`${what}: spot ${k}'s level ${s.level} has a bit beyond the models`)
    return bits
  })
}

// The tables are built as `JSON.parse` built them: arrays of their length (`Array.from`: a pushed
// one keeps up to half its length again spare), each entry a literal of its keys.

/** The parked spots from their sections, each as the build bakes it: `{ x, y, angle, level, truck? }`, its flags' bits (in the line's order of the models) moved onto `VEHICLE_MODELS`'. */
export const parkedOf = (
  xy: Int32Array,
  angles: Int32Array,
  flags: Int32Array,
  models: ReadonlyArray<VehicleModel>,
): Array<ParkedSpot> => {
  const own = models.map((m) => VEHICLE_MODELS.indexOf(m))
  models.forEach((m, k) => {
    if (own[k]! < 0) throw new Error(`map: the global file's flags name ${m}, which is no model`)
  })
  return Array.from({ length: angles.length }, (_, k) => {
    let level = 0
    for (let m = 0; m < models.length; m++) if ((flags[k]! & (1 << m)) !== 0) level |= 1 << own[m]!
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
