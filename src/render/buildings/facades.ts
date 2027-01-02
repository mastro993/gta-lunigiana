/**
 * Where a building's openings stand: which columns of windows and doors each wall carries, by its
 * type's rhythm, and how its storeys divide its walls. The wall lanterns hang between these columns
 * (`render/sky/lamp-places`), so the map build reads this module to bake them: a change to a column's place
 * or width is a rebuild of the maps. It reads only what the map file holds of a building, and no
 * recipe, so a change to a roof or a colour is none.
 *
 * @module render/buildings/facades
 */
import type { BuildingType } from "../../sim/map/building-types.ts"
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import { terrainY, yOf } from "../ground.ts"

/** The windows of a type, all alike. */
export interface Windows {
  /** Shutters, a glass pane, or a pane with a roller shutter part-way down. */
  readonly kind: "shutters" | "glass" | "roller"
  /** Width and height, m. */
  readonly w: number
  readonly h: number
  /** Its sill over the storey's floor, m. */
  readonly sill: number
  /** One column of them to this many metres of wall. */
  readonly every: number
  /** The most a column stands off its even place, m: an old house's windows keep no line. */
  readonly jitter?: number
  /** Share of the windows walled up, or never opened. */
  readonly blind?: number
  /** Hung in one row this far under the eaves, m, rather than one to a storey: a church's. */
  readonly under?: number
}

/** The openings of a type's walls. */
interface Rhythm {
  /** Its storey, floor to floor, m. */
  readonly storey: number
  /** None on a type whose walls are blank. */
  readonly windows?: Windows
  /** The door on the front, w m wide and h m tall; with `every`, a row of them, one to that many metres. */
  readonly door?: { readonly w: number; readonly h: number; readonly every?: number }
}

/**
 * Each type's rhythm: design values from the prototype the user chose the look on
 * (docs/specs/building-types/prototype.html) and photos, not measured.
 */
export const RHYTHMS = {
  borgo: {
    storey: 3,
    windows: { kind: "shutters", w: 0.75, h: 1.05, sill: 1, every: 2.6, jitter: 0.45, blind: 0.25 },
    door: { w: 1, h: 2.1 },
  },
  "tower-house": {
    storey: 3,
    windows: { kind: "shutters", w: 0.65, h: 0.85, sill: 1.1, every: 3, jitter: 0.4, blind: 0.45 },
    door: { w: 1.1, h: 2.3 },
  },
  palazzo: {
    storey: 3.6,
    windows: { kind: "shutters", w: 1.05, h: 1.8, sill: 0.8, every: 3.1 },
    door: { w: 1.7, h: 2.9 },
  },
  villa: {
    storey: 3.3,
    windows: { kind: "shutters", w: 1.2, h: 1.6, sill: 0.8, every: 3.6 },
    door: { w: 1.4, h: 2.3 },
  },
  villetta: {
    storey: 2.9,
    windows: { kind: "shutters", w: 1, h: 1.35, sill: 0.9, every: 3 },
    door: { w: 1.1, h: 2.2 },
  },
  "row-house": {
    storey: 2.9,
    windows: { kind: "shutters", w: 0.95, h: 1.35, sill: 0.9, every: 2.7 },
    door: { w: 1.1, h: 2.2 },
  },
  palazzina: {
    storey: 3,
    windows: { kind: "roller", w: 1.25, h: 1.45, sill: 0.9, every: 3.1 },
    door: { w: 1.4, h: 2.4 },
  },
  condominio: {
    storey: 3,
    windows: { kind: "roller", w: 1.25, h: 1.45, sill: 0.9, every: 3 },
    door: { w: 1.4, h: 2.4 },
  },
  "town-hall": {
    storey: 3.7,
    windows: { kind: "shutters", w: 1.1, h: 2.1, sill: 0.8, every: 3.3 },
    door: { w: 1.8, h: 3 },
  },
  school: {
    storey: 3.5,
    windows: { kind: "glass", w: 2.6, h: 1.7, sill: 0.9, every: 3.6 },
    door: { w: 2.4, h: 2.5 },
  },
  hospital: {
    storey: 3.4,
    windows: { kind: "glass", w: 1.8, h: 1.5, sill: 0.9, every: 3 },
    door: { w: 2.4, h: 2.5 },
  },
  police: {
    storey: 3.1,
    windows: { kind: "roller", w: 1.2, h: 1.4, sill: 0.9, every: 3.2 },
    door: { w: 1.6, h: 2.4 },
  },
  civic: {
    storey: 3.5,
    windows: { kind: "glass", w: 1.3, h: 1.8, sill: 0.8, every: 3.3 },
    door: { w: 1.8, h: 2.6 },
  },
  station: {
    storey: 3.8,
    windows: { kind: "shutters", w: 1.1, h: 2.1, sill: 0.8, every: 3.6 },
    door: { w: 1.6, h: 2.8 },
  },
  church: {
    storey: 9,
    windows: { kind: "glass", w: 0.9, h: 2.6, sill: 0, every: 4.5, under: 1.2 },
    door: { w: 2, h: 3.4 },
  },
  chapel: {
    storey: 5,
    windows: { kind: "glass", w: 0.5, h: 0.9, sill: 0, every: 4, under: 0.8 },
    door: { w: 1.2, h: 2.3 },
  },
  "bell-tower": {
    storey: 5,
    windows: { kind: "glass", w: 0.6, h: 1.3, sill: 2, every: 6 },
    door: { w: 1, h: 2.1 },
  },
  tower: {
    storey: 5,
    windows: { kind: "glass", w: 0.6, h: 1.3, sill: 2, every: 6 },
    door: { w: 1, h: 2.1 },
  },
  castle: {
    storey: 4.5,
    windows: { kind: "glass", w: 0.7, h: 1.2, sill: 1.8, every: 6, blind: 0.4 },
    door: { w: 2.4, h: 3.2 },
  },
  commercial: {
    storey: 4.5,
    windows: { kind: "glass", w: 3.2, h: 1.6, sill: 1, every: 5 },
    door: { w: 3, h: 2.6 },
  },
  "beach-club": {
    storey: 3,
    windows: { kind: "glass", w: 1.6, h: 1.2, sill: 0.9, every: 3 },
    door: { w: 1.6, h: 2.2 },
  },
  farmhouse: {
    storey: 3.1,
    windows: { kind: "shutters", w: 0.8, h: 1.1, sill: 1, every: 3.2, jitter: 0.25, blind: 0.1 },
    door: { w: 1.3, h: 2.3 },
  },
  barn: {
    storey: 3.8,
    windows: { kind: "glass", w: 0.8, h: 0.6, sill: 2.4, every: 3.3 },
    door: { w: 2.6, h: 2.9 },
  },
  metato: {
    storey: 2.5,
    windows: { kind: "glass", w: 0.5, h: 0.5, sill: 1.4, every: 5 },
    door: { w: 0.9, h: 1.8 },
  },
  industrial: { storey: 7.5, door: { w: 4.6, h: 4.6, every: 9 } },
  silo: { storey: 8 },
  substation: { storey: 4, door: { w: 1, h: 2.1 } },
  greenhouse: { storey: 3, door: { w: 2, h: 2.2 } },
  shed: { storey: 2.6, door: { w: 1, h: 2 } },
  garage: { storey: 2.7, door: { w: 2.5, h: 2.2, every: 3.2 } },
  ruin: {
    storey: 3,
    windows: { kind: "glass", w: 0.8, h: 1.1, sill: 1, every: 3.2, jitter: 0.3, blind: 0.4 },
  },
  construction: {
    storey: 3,
    windows: { kind: "glass", w: 1.2, h: 1.5, sill: 0.8, every: 3 },
    door: { w: 1.4, h: 2.4 },
  },
} as const satisfies Record<BuildingType, Rhythm>

/** The rhythm of a building's type. */
export const rhythmOf = ({ type }: Building): Rhythm => RHYTHMS[type]

/** The shortest wall that carries an opening, m. */
const SHORTEST = 2.5
/** Wall kept between an opening and its wall's corner, m. */
const CORNER = 0.4
/** The column's hash, apart from every other a building's id draws. */
const COLUMN = 31

/** A column of openings up a wall: its middle, m along the wall from its first corner, and half its width. */
export interface Column {
  readonly s: number
  readonly half: number
  /** Whether a door stands at its foot. */
  readonly door: boolean
}

/** The edge of `b`'s outline its door stands on: its front, else its longest edge no other building stands against; -1 where every edge is shared. */
export const doorEdge = (b: Building): number => {
  if (b.front !== undefined) return b.front
  const ring = b.outer,
    n = ring.length / 2
  let longest = 0,
    door = -1
  for (let i = 0; i < n; i++) {
    if (b.shared?.includes(i) === true) continue
    const j = (i + 1) % n,
      len = Math.hypot(ring[2 * j]! - ring[2 * i]!, ring[2 * j + 1]! - ring[2 * i + 1]!)
    if (len > longest) [longest, door] = [len, i]
  }
  return door
}

/**
 * The columns of openings on edge `edge` of `b`'s outline, a wall `len` m long: none on a wall under
 * SHORTEST or one another building stands against. The front's middle column holds the door.
 */
export const columnsOf = (b: Building, edge: number, len: number): Array<Column> => {
  if (len < SHORTEST || b.shared?.includes(edge) === true) return []
  const { windows, door } = rhythmOf(b),
    front = door !== undefined && edge === doorEdge(b),
    every = windows?.every ?? (front ? (door.every ?? len) : undefined)
  if (every === undefined) return []
  const count = Math.max(1, Math.floor(len / every))
  return Array.from({ length: count }, (_, k) => {
    const isDoor = front && (windows === undefined || k === Math.floor(count / 2)),
      half = Math.min(Math.max(isDoor ? door.w : 0, windows?.w ?? 0) / 2, len / count / 2 - CORNER),
      off = (windows?.jitter ?? 0) * (2 * hash01(b.id, edge, k, COLUMN) - 1),
      s = ((k + 0.5) * len) / count + off
    return {
      s: Math.min(len - CORNER - half, Math.max(CORNER + half, s)),
      half,
      door: isDoor,
    }
  })
}

/** What a building's walls rise over its storeys at most, m: its ground floor is raised, or the slope falls away under it. */
const RAISED = 1

/** How `b`'s walls, up to its eaves at render y `eave`, divide into storeys: how many, and each one's height, m, the top one's ceiling at the eaves. */
export const storeysOf = (
  b: Building,
  eave: number,
): { readonly count: number; readonly height: number } => {
  const walls = eave - yOf(b.z0),
    { storey } = rhythmOf(b),
    count = Math.max(1, Math.round((walls - RAISED) / storey))
  return { count, height: Math.max((walls - RAISED) / count, Math.min(storey, walls / count)) }
}

/**
 * Render y of a building's eaves: its wall height over its lowest ground, raised where the uphill
 * side would bury them (downhill facades grow), but no more than 6 m of slope: past that (terraces,
 * castle blocks) the building digs into the hill instead of becoming a tower.
 */
export const eaveOf = (b: Building): number => {
  let highest = -Number.MAX_VALUE
  for (let k = 0; k + 1 < b.outer.length; k += 2)
    highest = Math.max(highest, terrainY(b.outer[k]!, b.outer[k + 1]!))
  return Math.max(yOf(b.z0) + b.h, Math.min(highest, yOf(b.z0) + 6) + 2.5)
}
