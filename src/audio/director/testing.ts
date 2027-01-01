/**
 * Test kit for the director's tests: the tiles round its spots in memory (as around the player in
 * the game), real map spots, a director on a recording speaker with a seeded random source, and
 * `Heard` frames built from a few vehicles, people, animals, trains (on the map's own line, as the
 * audio schedule projects them) and happenings, at a calm mid-morning (10:10 on 22 October, the sun
 * 22° up, dry, the usual wind) under which every law of the day and the weather but the insects' is
 * the identity, unless a test sets its own sky or weather.
 *
 * @module audio/director/testing
 */
import { coverAt } from "../../sim/map/cover.ts"
import { groundZ } from "../../sim/map/ground.ts"
import { LINES, pointAt } from "../../sim/rail/lines.ts"
import type { TrainMotionValue, WeatherValue } from "../../sim/schema.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { NO_SNOW } from "../../sim/sky/climate.ts"
import { conditionsAt } from "../../sim/sky/local.ts"
import { initialWeather } from "../../sim/sky/weather.ts"
import { VEHICLES, type VehicleModel } from "../../sim/vehicles.ts"
import { screenAxes } from "../../sim/view.ts"
import { DISCHARGE } from "../../sim/water/flow.ts"
import type { Zone } from "../../sim/zones.ts"
import { skyAt } from "../index.ts"
import { ambienceAt, wallAt } from "../places.ts"
import type { HeardTrain } from "../rail-types.ts"
import { heardTrain } from "../rail.ts"
import { seeded } from "../speech/testing.ts"
import { HELD, residentAround } from "../testing.ts"
import type {
  Continuous,
  Happening,
  Heard,
  HeardAnimal,
  HeardPerson,
  HeardVehicle,
  OneShot,
  Placement,
  Speaker,
} from "../types.ts"
import { makeDirector } from "./index.ts"
import { USUAL_WIND } from "./sky.ts"

// Real map spots, found by probing the map.
/**
 * A meadow on Monte dei Bianchi, clear of buildings and ridges for 300 m to the south and screen-right: the UCS's woods
 * stand 21 m off, and 134 and 126 m of them lie on those paths.
 */
export const MEADOW = { x: -329, y: 1078 }
/**
 * How far south across `MEADOW` a Panda at full load is heard in the tests' calm, m: all the way to 239 m under the wind law from 18 m
 * a.s.l. (`ALTITUDE` in world.ts), which puts the meadow's usual wind 5.4 dB over its tuning on lucido's floor of 230.3 m (all the way
 * to 288 m, then to 322 m with gaps).
 */
export const ACROSS_MEADOW = 230
/**
 * An olive grove 2 km west of Monzone, open ground to the sound (`AMBIENCE` in src/audio/places.ts), with no wood within 103 m
 * nor building within 160 m (a meadow with no tree within 99 m before the groves).
 */
export const GROVE = { x: -2290, y: 990 }
/** A lane at Pian del Molino with a 10.7 m building 30 m east (`BEHIND`) and open ground 30 m north-west (`OPEN`). */
export const STREET = { x: -916.6, y: 1706.8 }
/** Behind the 10.7 m building east of `STREET`. */
export const BEHIND = { x: -886.6, y: 1706.8 }
/** The open ground north-west of `STREET`. */
export const OPEN = { x: -937.8, y: 1728 }
/** A wooded ridge above Aiola (900 m), with no water within 400 m. */
export const RIDGE = { x: 1600, y: -494.5 }
/** Monzone station, 68 m from the Torrente Lucido. */
export const STATION = { x: -494, y: 437 }
/** A street 50 m from Monzone Alto's tower. */
export const BELFRY = { x: -41.8, y: -306.6 }
/** The woods above Isolano, in earshot of eleven bell towers. */
export const HILLSIDE = { x: -950, y: 71 }
/** The street of Monzone where the game starts, 50 m from the Lucido behind the houses. */
export const SPAWN = { x: -412.6, y: 437.8 }
/** A bank 15 m from the Lucido, with nothing in the way. */
export const BANK = { x: -418.6, y: 395.8 }
/** Monte San Giorgio's west flank, in the open under a rock face, 400 m from `EAST_FLANK`. */
export const WEST_FLANK = { x: 785.7, y: -563.4 }
/** Monte San Giorgio's east flank, 400 m from `WEST_FLANK` across the mountain. */
export const EAST_FLANK = { x: 1185.7, y: -563.4 }
/** The rendered wall of a house in Monzone built since 1954 (an older one is rubble stone), on its cobbles. */
export const HOUSE_WALL = { x: -381.85, y: 458.61 }
/** Gragnola's centre, walled in on every side. */
export const GRAGNOLA = { x: -1751.2, y: 3360.4 }
/** The riverbed's gravel 16 m under a bridge's asphalt deck. */
export const UNDER_BRIDGE = { x: -1190.3, y: 1273.1 }

// The tiles round every spot in memory: the director hears the exact map wherever a test listens, as the game does around
// the player.
residentAround(
  [
    MEADOW,
    GROVE,
    STREET,
    BEHIND,
    OPEN,
    RIDGE,
    STATION,
    BELFRY,
    HILLSIDE,
    SPAWN,
    BANK,
    WEST_FLANK,
    EAST_FLANK,
    HOUSE_WALL,
    GRAGNOLA,
    UNDER_BRIDGE,
  ],
  HELD,
)

/**
 * An earth bank on `MEADOW`'s meadow, where a car's wall hit is the bank's earth on the grass: the point on a 1 m grid
 * nearest the one 10 m south of `MEADOW` with no trunk, building or barrier in `wallAt`'s reach and the meadow under it,
 * found by geometry, as the canopy's trees stand along the meadow's edge (issue #143).
 */
export const MEADOW_BANK = (() => {
  const from = { x: MEADOW.x, y: MEADOW.y - 10 }
  for (let r = 0; r <= 30; r++)
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++) {
        const x = from.x + dx,
          y = from.y + dy
        if (
          Math.max(Math.abs(dx), Math.abs(dy)) === r &&
          coverAt(x, y) === "meadow" &&
          wallAt(x, y) === "earth"
        )
          return { x, y }
      }
  throw new Error(`no earth bank within 30 m of ${from.x}, ${from.y}`)
})()

/**
 * Open ground near `MEADOW` with no tree in its ambience: the point on a 20 m grid nearest `MEADOW` whose woods and groves share
 * is none, found by geometry.
 */
export const FIELD = (() => {
  for (let r = 0; r <= 15; r++)
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++) {
        const x = MEADOW.x + 20 * dx,
          y = MEADOW.y + 20 * dy
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ambienceAt(x, y).trees === 0)
          return { x, y }
      }
  throw new Error(`no treeless ground within 300 m of ${MEADOW.x}, ${MEADOW.y}`)
})()

/** One frame at 60 Hz, s. */
export const FRAME = 1 / 60
/** Screen-right on the ground, with the view in its home seat. */
export const SCREEN_RIGHT = screenAxes(0).right
/** Due south on the ground. */
export const SOUTH = { x: 0, y: -1 }
/** A Panda's mass, t. */
export const PANDA = VEHICLES.panda.mass / 1000

/** Game time `hour`:`minute` on 22 October 2026, Rome time, `days` later. */
export const at = (hour: number, minute = 0, days = 0): number =>
  utcFromRome((daysFromCivil(2026, 10, 22) + days) * DAY + hour * 3600 + minute * 60)
/** Game time `hour`:`minute` on `day` `month` 2026, Rome time. */
export const on = (month: number, day: number, hour: number, minute = 0): number =>
  utcFromRome(daysFromCivil(2026, month, day) * DAY + hour * 3600 + minute * 60)
/** The tests' sky: 10:10 on 22 October, the sun 22° up, past the dawn chorus. */
export const MORNING = skyAt(at(10, 10))
/** The tests' weather: clear and dry, no snow on the map, the wind the law was tuned for with the valley's usual gusts. */
export const CALM: WeatherValue = {
  ...initialWeather(MORNING.seconds, 1),
  wind: USUAL_WIND,
  gust: 1.5,
  snowLine: NO_SNOW,
}

/** `CALM` under a clear sky. */
export const CLEAR: WeatherValue = { ...CALM, cloud: 0 }

/** `weather` with the air mass that brings `spot` to `celsius` at game time `t`. */
export const warmed = (
  spot: { readonly x: number; readonly y: number },
  t: number,
  celsius: number,
  weather: WeatherValue = CLEAR,
): WeatherValue => ({
  ...weather,
  anomaly:
    celsius -
    conditionsAt(t, { ...weather, anomaly: 0 }, spot.x, spot.y, groundZ(spot.x, spot.y)).celsius,
})

/** `CALM` raining `precip` mm/h at sea level (more uphill). */
export const raining = (precip: number): WeatherValue => ({ ...CALM, cloud: 1, precip })

// The speech tests' mulberry32: a plain LCG's consecutive draws correlate, so a rare event's draw fixed the line drawn next.
export { seeded }

/** A one-shot played at speaker time `t`, `delay` s ahead. */
export interface Played {
  readonly sound: OneShot
  readonly at: Placement
  readonly delay: number
  readonly t: number
}

/** A director on a recording speaker whose clock (from `t`; 0 is no context yet) the test advances by `dt` per `hear`. */
export const rig = (
  t = 1,
  combatCaption?: (text: string, delay: number, seconds: number) => void,
) => {
  let holding = new Map<string, { readonly sound: Continuous; readonly at: Placement }>()
  let held = holding
  /** The reverb as the last frame left it: a street's (0) or a bore's (1). */
  let boreShare = 0
  const plays: Array<Played> = [],
    stops: Array<{ readonly sound: OneShot; readonly t: number }> = [],
    renders: Array<{ readonly sound: OneShot; readonly soon: boolean; readonly t: number }> = []
  const speaker: Speaker = {
    now: () => t,
    hold: (key, sound, at) => void holding.set(key, { sound, at }),
    render: (sound, soon) => void renders.push({ sound, soon, t }),
    play: (sound, at, delay) => void plays.push({ sound, at, delay, t }),
    stop: (sound) => void stops.push({ sound, t }),
    bore: (share) => void (boreShare = share),
    flush: () => {
      held = holding
      holding = new Map()
    },
  }
  const director = makeDirector(speaker, {
    random: seeded(7),
    ...(combatCaption === undefined ? {} : { combatCaption }),
  })
  return {
    plays,
    /** The one-shots asked for ahead of their play, and when. */
    renders,
    /** The one-shots stopped, and when. */
    stops,
    /** The speaker's time now. */
    now: () => t,
    /** What the last frame held. */
    held: () => held,
    /** Which reverb the last frame rang: a street's (0) or a tunnel bore's (1). */
    bore: () => boreShare,
    hear: (heard: Heard, frames = 1, dt = FRAME) => {
      for (let i = 0; i < frames; i++) {
        t += dt
        director.hear(heard)
      }
    },
    /** Plays of `kind` since it was last taken. */
    take: (kind: OneShot["kind"]): Array<Played> => {
      const taken = plays.filter((p) => p.sound.kind === kind)
      plays.splice(0, plays.length, ...plays.filter((p) => p.sound.kind !== kind))
      return taken
    },
  }
}

/** Vehicle `id`, idling on its wheels at `at`. */
export const car = (
  id: number,
  model: VehicleModel,
  at: { readonly x: number; readonly y: number },
  more: Partial<HeardVehicle> = {},
): HeardVehicle => ({
  id,
  model,
  x: at.x,
  y: at.y,
  z: groundZ(at.x, at.y) + VEHICLES[model].cg,
  angle: 0,
  vx: 0,
  vy: 0,
  rpm: VEHICLES[model].engine.idle,
  load: 0,
  wheelsDown: true,
  hullDown: false,
  running: true,
  mine: false,
  damage: 0,
  misfire: false,
  burning: false,
  drowned: false,
  ...more,
})
/** A Panda revving at the redline under full load. */
export const FULL = { rpm: VEHICLES.panda.engine.redline, load: 1 } as const
/** Person `id` standing at `at` on the highest ground there: a man, walking. */
export const person = (
  id: number,
  at: { readonly x: number; readonly y: number },
  more: Partial<HeardPerson> = {},
): HeardPerson => ({
  id,
  x: at.x,
  y: at.y,
  z: groundZ(at.x, at.y),
  vx: 0,
  vy: 0,
  player: false,
  age: "adult",
  female: false,
  mood: "walk",
  fx: at.x,
  fy: at.y,
  down: false,
  dead: false,
  ...more,
})
/** Animal `id` of `species`, idle at `at` on the highest ground there, of its species' usual size. */
export const animal = (
  id: number,
  species: HeardAnimal["species"],
  at: { readonly x: number; readonly y: number },
  more: Partial<HeardAnimal> = {},
): HeardAnimal => ({
  id,
  species,
  x: at.x,
  y: at.y,
  z: groundZ(at.x, at.y),
  vx: 0,
  vy: 0,
  size: 1,
  mood: "idle",
  down: false,
  dead: false,
  ...more,
})
/** An ATR 220, train `id`, on the map's line with its active cab's nose at s, facing `facing` (+s unless −1), moving as `motion` says (standing, power off, by default), the player's when `mine`. */
export const train = (
  id: number,
  s: number,
  motion: Partial<TrainMotionValue> = {},
  mine = false,
): HeardTrain =>
  heardTrain(
    id,
    "atr220",
    { line: 0, s, prev: s, v: 0, facing: 1, power: 0, brake: 0, ...motion },
    mine,
  )!
/** `metres` off the map's line at s, to its right (left when negative), on the ground there. */
export const beside = (s: number, metres: number) => {
  const at = pointAt(LINES[0]!, s)
  return { x: at.x + Math.sin(at.angle) * metres, y: at.y - Math.cos(at.angle) * metres }
}

/** The listener at `at` (in `car` when given, else on the highest ground there), with `more` of the world, at the tests' sky and weather and the rivers' usual flow unless it sets them. */
export const world = (
  at: { readonly x: number; readonly y: number },
  more: Partial<Heard> = {},
  car?: number,
): Heard => ({
  listener: { x: at.x, y: at.y, z: groundZ(at.x, at.y), vx: 0, vy: 0, car, yaw: 0 },
  vehicles: [],
  people: [],
  animals: [],
  trains: [],
  crossings: [],
  fires: [],
  happenings: [],
  horn: false,
  lowHorn: false,
  sky: MORNING,
  weather: CALM,
  discharge: DISCHARGE.usual,
  ...more,
})
/** `metres` from `from` toward `dir` (screen-right by default). */
export const away = (
  from: { readonly x: number; readonly y: number },
  metres: number,
  dir: { readonly x: number; readonly y: number } = SCREEN_RIGHT,
) => ({ x: from.x + metres * dir.x, y: from.y + metres * dir.y })
/** Car `car`, a Panda, hitting a wall at `at` on its `zone` (nose first). */
export const wallHit = (
  at: { readonly x: number; readonly y: number },
  speed: number,
  car = 1,
  zone: Zone = "front",
): Extract<Happening, { readonly hit: "wall" | "car" | "ground" }> => ({
  kind: "impact",
  hit: "wall",
  x: at.x,
  y: at.y,
  speed,
  mass: PANDA,
  car,
  body: { model: "panda", zone },
})
