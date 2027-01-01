/**
 * Wildfire: how an explosion near vegetation sets it alight, and how the fire spreads. The ground
 * burns in cells of 4 m, each by its land cover (`FUEL`): a burning cell lights each of its eight
 * neighbours by chance over the time it burns, the chance Alexandridis et al. fitted to the 1990
 * Spetses fire (Applied Mathematics and Computation 204, 2008), which grows with the wind toward the
 * neighbour and up a slope, times how dry the ground is there. A real fire would go on for hours, so
 * each of these has a way to go (`REACH`), which every cell it crosses spends: it dies within some
 * tens of metres, farther downwind and in a drought. Wet or snowy ground takes no fire.
 *
 * @module wildfire
 */
import { Ops, type Random } from "@typeonce/ritmo-math"

import { type Cover, coverAt } from "./map/cover.ts"
import { heightAt, inPlay } from "./map/index.ts"
import { surfaceAt } from "./map/surface.ts"
import { indoors } from "./population/farms.ts"
import type { WildfireValue } from "./scars.ts"
import { STEP } from "./schema.ts"
import type { GroundWeather } from "./sky/local.ts"

/** A cell's side, m. */
export const FIRE_CELL = 4

/** How a land cover burns: how readily it takes fire beside grass (the model's vegetation factor), how long a cell burns (s) and how high its flames stand (m). */
interface Fuel {
  readonly catches: number
  readonly lasts: readonly [number, number]
  readonly flames: number
}
const GRASS: Fuel = { catches: 1, lasts: [9, 15], flames: 1.2 },
  CROPS: Fuel = { catches: 0.7, lasts: [9, 15], flames: 1 },
  SCRUB: Fuel = { catches: 1.4, lasts: [16, 26], flames: 2 },
  WOOD: Fuel = { catches: 1.4, lasts: [22, 36], flames: 3 }

/** What burns, by land cover: the catching is the model's (woods and scrub 1.4, fields 0.7), the times and heights are TUNED. Every other cover takes no fire. */
const FUEL: Readonly<Partial<Record<Cover, Fuel>>> = {
  forest: WOOD,
  conifer: WOOD,
  mixed: WOOD,
  olive: SCRUB,
  scrub: SCRUB,
  meadow: GRASS,
  grassland: GRASS,
  piste: GRASS,
  park: GRASS,
  residential: GRASS,
  farmland: CROPS,
  vineyard: CROPS,
}

/** The model's fitted values: the chance on level ground in still air, the wind's two (per m/s) and the slope's (per degree). */
const MODEL = { chance: 0.58, wind: 0.045, across: 0.131, slope: 0.078 } as const
/** No neighbour is surer than this to take fire. */
const SUREST = 0.95
/** How far a fire gets from where the blast lit it, m, drawn for each blast, and how many times as far in the worst drought. TUNED. */
const REACH = { way: [16, 26], drought: 2 } as const
/** A wind of this speed, m/s, doubles a fire's way downwind and halves it upwind. */
const CARRIES = 6
/** The share of the burnable cells within a blast's reach it lights, on dry ground. */
const LIGHTS = 0.75
/** Cells burning at once, at most: past it nothing new catches until some burn out (a cost bound). */
export const MOST_BURNING = 240
/** The fires spread and burn out this often, steps (0.5 s). */
export const SPREADS_EVERY = 30
/** A cell takes this many steps (0.5 s) at most to catch once lit, so they do not all flare at once. */
const CATCHES = 30

/** The weather a fire burns in: the ground's wet and snow at a point, the wind there (m/s) and the woods' dryness (0 to 1). */
export interface FireWeather {
  readonly ground: (x: number, y: number, z: number) => GroundWeather
  readonly wind: (z: number) => { readonly x: number; readonly y: number }
  readonly drought: number
}

type Burning = Readonly<WildfireValue["burning"][number]>
type Cell = Readonly<WildfireValue["burnt"][number]>
/** The wildfires' cells (`Wildfire`), as a step reads them. */
export interface Fire {
  readonly burning: ReadonlyArray<Burning>
  readonly burnt: ReadonlyArray<Cell>
}

/** A cell's key in a set. */
const keyOf = ({ i, j }: Cell): string => `${i},${j}`
/** The middle of cell `k` along either axis, m. */
export const middleOf = (k: number): number => (k + 0.5) * FIRE_CELL
/** The cell `v` m along either axis lies in. */
const cellOf = (v: number): number => Math.floor(v / FIRE_CELL)

/** How high the flames stand over the land cover at (x, y), m. */
export const flamesAt = (x: number, y: number): number => FUEL[coverAt(x, y)]?.flames ?? 0

/** What burns at (x, y): nothing on a road, in a building or past the map's edge. */
const fuelAt = (x: number, y: number): Fuel | undefined => {
  if (!inPlay(x, y)) return undefined
  const fuel = FUEL[coverAt(x, y)]
  if (fuel === undefined) return undefined
  const surface = surfaceAt(x, y)
  return (surface === "grass" || surface === "leaves") && !indoors(x, y) ? fuel : undefined
}

/** How well ground takes fire, 0 (wet through or under snow) to 1 (dry). */
const dryOf = ({ wet, snow }: GroundWeather): number => (1 - wet) ** 2 * (1 - snow)

const catches = (
  fuel: Fuel,
  cell: Cell,
  left: number,
  step: number,
  random: Random.Random,
): Burning => {
  const lit = step + random.integer(0, CATCHES),
    lasts = random.range(fuel.lasts[0], fuel.lasts[1])
  return { ...cell, lit, out: lit + Math.round(lasts * STEP.hz), left }
}

/** `fire` once a blast at (x, y) at `step` has lit what grows within `radius` m of it: each dry, burnable cell by chance. */
export const light = (
  fire: Fire,
  x: number,
  y: number,
  radius: number,
  step: number,
  weather: FireWeather,
  random: Random.Random,
): Fire => {
  const taken = new Set([...fire.burning, ...fire.burnt].map(keyOf)),
    lit: Array<Burning> = [],
    way = random.range(REACH.way[0], REACH.way[1]) * (1 + (REACH.drought - 1) * weather.drought)
  for (let i = cellOf(x - radius); i <= cellOf(x + radius); i++)
    for (let j = cellOf(y - radius); j <= cellOf(y + radius); j++) {
      const cell = { i, j },
        cx = middleOf(i),
        cy = middleOf(j)
      if (Ops.hypot(cx - x, cy - y) > radius || taken.has(keyOf(cell))) continue
      const fuel = fuelAt(cx, cy)
      if (fuel === undefined) continue
      const dry = dryOf(weather.ground(cx, cy, heightAt(cx, cy)))
      if (random.next() < LIGHTS * dry) lit.push(catches(fuel, cell, way, step, random))
    }
  const room = MOST_BURNING - fire.burning.length
  return lit.length === 0 ? fire : { ...fire, burning: [...fire.burning, ...lit.slice(0, room)] }
}

/** The chance a burning cell lights a neighbour while it burns, its fuel as `ready` as that (the fuel's catching times its dryness), in a wind of `speed` m/s, `along` its share toward the neighbour (a cosine), up a slope of `rise` m a metre. */
export const chanceOf = (ready: number, speed: number, along: number, rise: number): number => {
  const wind = Ops.exp(speed * (MODEL.wind + MODEL.across * (along - 1))),
    slope = Ops.exp(MODEL.slope * ((Ops.atan2(rise, 1) * 180) / Math.PI))
  return Math.min(SUREST, MODEL.chance * ready * wind * slope)
}

/** The neighbours a cell may light. */
const ROUND = [-1, 0, 1]
  .flatMap((i) => [-1, 0, 1].map((j) => ({ i, j })))
  .filter((d) => d.i !== 0 || d.j !== 0)

/**
 * `fire` `SPREADS_EVERY` steps on, at `step`: the cells whose time is up are burnt, and each still
 * burning lights its neighbours by its chance over the time it burns, as long as its fire has way
 * left. `within` says where it may spread: the map out of the player's reach is not in memory.
 */
export const spread = (
  fire: Fire,
  step: number,
  weather: FireWeather,
  random: Random.Random,
  within: (x: number, y: number) => boolean,
): Fire => {
  const burning = fire.burning.filter(({ out }) => out > step),
    gone = fire.burning.filter(({ out }) => out <= step).map(({ i, j }) => ({ i, j })),
    taken = new Set([...fire.burning, ...fire.burnt].map(keyOf))
  for (const from of fire.burning) {
    if (from.lit > step || from.out <= step) continue
    const x = middleOf(from.i),
      y = middleOf(from.j)
    if (!within(x, y)) continue
    const z = heightAt(x, y),
      wind = weather.wind(z),
      speed = Ops.hypot(wind.x, wind.y),
      share = SPREADS_EVERY / (from.out - from.lit)
    for (const d of ROUND) {
      if (burning.length >= MOST_BURNING) break
      const cell = { i: from.i + d.i, j: from.j + d.j }
      if (taken.has(keyOf(cell))) continue
      const far = Ops.hypot(d.i, d.j) * FIRE_CELL,
        along = speed > 0 ? ((d.i * wind.x + d.j * wind.y) * FIRE_CELL) / (far * speed) : 0,
        // Farther on downwind and less far upwind than in still air.
        left = from.left - far * Ops.pow(2, (-along * speed) / CARRIES)
      if (left <= 0) continue
      // Over the whole time it burns the chances add up to `chance`; the surest first, as most draws fail it and need no map.
      const draw = random.next(),
        lights = (chance: number) => draw < 1 - Ops.pow(1 - chance, share)
      if (!lights(SUREST)) continue
      const cx = middleOf(cell.i),
        cy = middleOf(cell.j),
        fuel = fuelAt(cx, cy)
      if (fuel === undefined) continue
      const up = heightAt(cx, cy),
        chance = chanceOf(
          fuel.catches * dryOf(weather.ground(cx, cy, up)),
          speed,
          along,
          (up - z) / far,
        )
      if (!lights(chance)) continue
      taken.add(keyOf(cell))
      burning.push(catches(fuel, cell, left, step, random))
    }
  }
  return { burning, burnt: [...fire.burnt, ...gone] }
}
