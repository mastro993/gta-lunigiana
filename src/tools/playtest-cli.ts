// The playtest bot's command line: its usage, and the parse of a line into a command (the mode, its
// URL and its flags, each checked: spots, days, routes and the positive numbers) that
// src/tools/playtest.ts runs.
import { parseArgs } from "node:util"

import {
  GRAPHICS_KEYS,
  GRAPHICS_LEVELS,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  type GraphicsKey,
  type GraphicsSwitches,
} from "../render/graphics.ts"
import { isRegime, type Regime } from "../sim/sky/regimes.ts"
import type { Profile } from "./playtest-perf.ts"

/** What the CLI prints after a bad line's error. */
export const USAGE = `usage: node src/tools/playtest.ts shots <url> <outdir> <name>:<x>,<y>[,<texels/m>] … [map] [--port N] [--wait s] [--date YYYY-MM-DD] [--time HH:MM] [--weather regime] [--graphics preset[,switch=level…]]
       node src/tools/playtest.ts frames <url> <outdir> <base src path> <name>:<x>,<y>[,<texels/m>] … [--port N] [--wait s] [--date YYYY-MM-DD] [--time HH:MM] [--weather regime] [--size WxH] [--rounds N] [--graphics preset[,switch=level…]] …
       node src/tools/playtest.ts perf <url> [--desktop] [--warm] [--port N] [--seconds s] [--at x,y [--traffic N]] [--date YYYY-MM-DD] [--time HH:MM]
       node src/tools/playtest.ts drive <url> [--port N] [--speed m/s] [--seconds s] [--route x1,y1,x2,y2,…]
shots, frames, drive and perf --at need a dev build (pnpm exec vite: window.gta); perf works on dev and production builds`

/** A place to shoot: x east and y north in map metres, at `zoom` texels per metre when set; or the full map. */
export type Spot =
  | {
      readonly kind: "spot"
      readonly name: string
      readonly x: number
      readonly y: number
      readonly zoom?: number
    }
  | { readonly kind: "map" }

/** A parsed command line. */
export type Command =
  | {
      readonly command: "shots"
      readonly url: string
      readonly outdir: string
      readonly spots: ReadonlyArray<Spot>
      readonly port: number
      readonly waitS: number
      /** Unset: the day the game starts on. */
      readonly date?: Day
      /** Rome's second of the day the clock is held at; unset: noon with a `date`, else the clock runs. */
      readonly time?: number
      /** The weather held while the clock is; unset: clear. */
      readonly weather?: Regime
      /** The graphics switches the page plays at; unset: High's, a desktop's first launch. */
      readonly graphics?: GraphicsSwitches
    }
  | {
      readonly command: "frames"
      readonly url: string
      readonly outdir: string
      /** The URL path of the base's `src` tree on the dev server, whose `render/pipeline.ts` draws the frames compared. */
      readonly base: string
      readonly spots: ReadonlyArray<Extract<Spot, { kind: "spot" }>>
      readonly port: number
      readonly waitS: number
      readonly date?: Day
      /** Rome's second of the day the clock is held at; unset: noon. */
      readonly time?: number
      /** The weather held; unset: clear. */
      readonly weather?: Regime
      /** The page's CSS size at a device pixel ratio of 1; unset: 1280×720. */
      readonly size?: { readonly width: number; readonly height: number }
      /** Rounds of 30 frames timed per graphics set, each set taking its turn each round. */
      readonly rounds: number
      /** The graphics switches both views draw the scene at, then every set timed in turns; unset: High's, a desktop's first launch. */
      readonly graphics?: ReadonlyArray<GraphicsSwitches>
    }
  | {
      readonly command: "perf"
      readonly url: string
      readonly port: number
      /** The device the cold start is measured as: the phone unless --desktop. */
      readonly profile: Profile
      /** Measure a second visit, after a first let the service worker keep the files (production builds only), not a first one. */
      readonly warm: boolean
      readonly seconds: number
      /** Unset: where the game starts the player. */
      readonly at?: { readonly x: number; readonly y: number }
      /** With `at`: wait until this many traffic vehicles stand round the player before measuring. */
      readonly traffic?: number
      /** Unset: the day the game starts on. */
      readonly date?: Day
      /** Rome's second of the day the clock is held at; unset: noon with a `date`, else the clock runs. */
      readonly time?: number
    }
  | {
      readonly command: "drive"
      readonly url: string
      readonly port: number
      /** m/s along the route. */
      readonly speed: number
      /** Unset: the route's length at `speed`. */
      readonly seconds?: number
      /** Flat x, y pairs in map metres; unset: `defaultRoute()`. */
      readonly route?: ReadonlyArray<number>
    }

/** A calendar day. */
export interface Day {
  readonly year: number
  readonly month: number
  readonly day: number
}

/** Parses `YYYY-MM-DD`. */
const parseDay = (text: string): Day => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const [year, month, day] = [match?.[1], match?.[2], match?.[3]].map(Number)
  if (match === null || month! < 1 || month! > 12 || day! < 1 || day! > 31)
    throw new Error(`bad --date "${text}": want YYYY-MM-DD`)
  return { year: year!, month: month!, day: day! }
}

/** Parses `HH:MM` (00:00–23:59) into a second of the day. */
const parseTime = (text: string): number => {
  const match = /^(\d{2}):(\d{2})$/.exec(text)
  const [hour, minute] = [match?.[1], match?.[2]].map(Number)
  if (match === null || hour! > 23 || minute! > 59)
    throw new Error(`bad --time "${text}": want HH:MM`)
  return hour! * 3600 + minute! * 60
}

/** Parses `map` or `<name>:<x>,<y>[,<texels/m>]`; the name becomes a file name, so it holds only letters, digits, `_` and `-`. */
export const parseSpot = (text: string): Spot => {
  if (text === "map") return { kind: "map" }
  const match = /^([\w-]+):([^,]+),([^,]+)(?:,([^,]+))?$/.exec(text)
  const [x, y, zoom] = [match?.[2], match?.[3], match?.[4]].map((v) =>
    v === undefined ? undefined : Number(v),
  )
  if (match === null || !Number.isFinite(x) || !Number.isFinite(y))
    throw new Error(`bad spot "${text}": want <name>:<x>,<y>[,<texels/m>] or map`)
  if (zoom !== undefined && !(zoom > 0)) throw new Error(`bad zoom in "${text}": want texels/m > 0`)
  return { kind: "spot", name: match[1]!, x: x!, y: y!, ...(zoom === undefined ? {} : { zoom }) }
}

const positive = (text: string | undefined, fallback: number, flag: string): number => {
  const value = text === undefined ? fallback : Number(text)
  if (!(value > 0) || !Number.isFinite(value)) throw new Error(`bad ${flag} "${text}"`)
  return value
}

/** A whole `flag` of at least 1, `fallback` when unset. */
const count = (text: string | undefined, fallback: number, flag: string): number => {
  const value = positive(text, fallback, flag)
  if (!Number.isInteger(value)) throw new Error(`bad ${flag} "${text}"`)
  return value
}

const parseWeather = (text: string): Regime => {
  if (!isRegime(text))
    throw new Error(`bad --weather "${text}": want a regime (clear, fog, storm, …)`)
  return text
}

/** Parses `preset[,switch=level…]`: the preset's switches, each named one set to its level. */
const parseGraphics = (text: string): GraphicsSwitches => {
  const [name, ...changes] = text.split(",")
  const preset = GRAPHICS_PRESET_IDS.find((id) => id === name)
  if (preset === undefined)
    throw new Error(
      `bad --graphics "${text}": want ${GRAPHICS_PRESET_IDS.join(", ")}[,switch=level…]`,
    )
  const switches: Record<GraphicsKey, unknown> = { ...GRAPHICS_PRESETS[preset].switches }
  for (const change of changes) {
    const [key, level] = change.split("=")
    const known = GRAPHICS_KEYS.find((k) => k === key)
    const value =
      known && (GRAPHICS_LEVELS[known] as ReadonlyArray<unknown>).find((l) => String(l) === level)
    if (known === undefined || value === undefined)
      throw new Error(
        `bad --graphics "${text}": want switch=level, a switch of ${GRAPHICS_KEYS.join(", ")}`,
      )
    switches[known] = value
  }
  return switches as GraphicsSwitches
}

/** Parses shots' one `--graphics`. */
const parseOneGraphics = (texts: ReadonlyArray<string>): GraphicsSwitches => {
  const [text, ...more] = texts
  if (text === undefined || more.length > 0) throw new Error("shots takes one --graphics")
  return parseGraphics(text)
}

/** Parses `WxH`, CSS pixels. */
const parseSize = (text: string): { width: number; height: number } => {
  const match = /^(\d+)x(\d+)$/.exec(text)
  const [width, height] = [match?.[1], match?.[2]].map(Number)
  if (match === null || !(width! > 0) || !(height! > 0))
    throw new Error(`bad --size "${text}": want WxH`)
  return { width: width!, height: height! }
}

const parseRoute = (text: string): Array<number> => {
  const route = text.split(",").map((v) => (v.trim() === "" ? Number.NaN : Number(v)))
  if (route.length < 4 || route.length % 2 !== 0 || !route.every(Number.isFinite))
    throw new Error(`bad --route "${text}": want x1,y1,x2,y2,… (two points or more)`)
  return route
}

/** Parses the arguments after the script's name; throws on a bad line (the CLI prints the usage after the error). */
export const parseCli = (argv: ReadonlyArray<string>): Command => {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      port: { type: "string" },
      wait: { type: "string" },
      seconds: { type: "string" },
      speed: { type: "string" },
      route: { type: "string" },
      date: { type: "string" },
      time: { type: "string" },
      weather: { type: "string" },
      graphics: { type: "string", multiple: true },
      size: { type: "string" },
      rounds: { type: "string" },
      at: { type: "string" },
      traffic: { type: "string" },
      desktop: { type: "boolean" },
      warm: { type: "boolean" },
    },
  })
  const port = positive(values.port, 9333, "--port")
  if (!Number.isInteger(port) || port > 65_535) throw new Error(`bad --port "${values.port}"`)
  const [command, url, ...rest] = positionals
  if (url !== undefined && !URL.canParse(url)) throw new Error(`bad url "${url}"`)
  if (command === "shots" && url !== undefined && rest.length >= 2) {
    const [outdir, ...spots] = rest as [string, ...Array<string>]
    // The weather is held with the clock: a running clock leaves the weather to chance.
    if (values.weather !== undefined && values.time === undefined && values.date === undefined)
      throw new Error("--weather needs --time or --date")
    return {
      command,
      url,
      outdir,
      spots: spots.map(parseSpot),
      port,
      waitS: positive(values.wait, 6, "--wait"),
      ...(values.date === undefined ? {} : { date: parseDay(values.date) }),
      ...(values.time === undefined ? {} : { time: parseTime(values.time) }),
      ...(values.weather === undefined ? {} : { weather: parseWeather(values.weather) }),
      ...(values.graphics === undefined ? {} : { graphics: parseOneGraphics(values.graphics) }),
    }
  }
  if (command === "frames" && url !== undefined && rest.length >= 3) {
    const [outdir, base, ...spots] = rest as [string, string, ...Array<string>]
    return {
      command,
      url,
      outdir,
      base: base.replace(/\/+$/, ""),
      spots: spots.map((text) => {
        const spot = parseSpot(text)
        if (spot.kind === "map") throw new Error("frames compares spots, not the map")
        return spot
      }),
      port,
      waitS: positive(values.wait, 6, "--wait"),
      ...(values.date === undefined ? {} : { date: parseDay(values.date) }),
      ...(values.time === undefined ? {} : { time: parseTime(values.time) }),
      ...(values.weather === undefined ? {} : { weather: parseWeather(values.weather) }),
      ...(values.size === undefined ? {} : { size: parseSize(values.size) }),
      rounds: count(values.rounds, 5, "--rounds"),
      ...(values.graphics === undefined ? {} : { graphics: values.graphics.map(parseGraphics) }),
    }
  }
  if (command === "perf" && url !== undefined && rest.length === 0) {
    const at = values.at?.split(",").map((v) => (v.trim() === "" ? Number.NaN : Number(v)))
    if (at !== undefined && (at.length !== 2 || !at.every(Number.isFinite)))
      throw new Error(`bad --at "${values.at}": want x,y`)
    const traffic = values.traffic === undefined ? undefined : Number(values.traffic)
    if (traffic !== undefined && !(Number.isInteger(traffic) && traffic > 0))
      throw new Error(`bad --traffic "${values.traffic}": want a whole number over 0`)
    if (traffic !== undefined && at === undefined) throw new Error("--traffic needs --at")
    return {
      command,
      url,
      port,
      profile: values.desktop === true ? "desktop" : "phone",
      warm: values.warm === true,
      seconds: positive(values.seconds, 10, "--seconds"),
      ...(at === undefined ? {} : { at: { x: at[0]!, y: at[1]! } }),
      ...(traffic === undefined ? {} : { traffic }),
      ...(values.date === undefined ? {} : { date: parseDay(values.date) }),
      ...(values.time === undefined ? {} : { time: parseTime(values.time) }),
    }
  }
  if (command === "drive" && url !== undefined && rest.length === 0)
    return {
      command,
      url,
      port,
      speed: positive(values.speed, 40, "--speed"),
      ...(values.seconds === undefined
        ? {}
        : { seconds: positive(values.seconds, 0, "--seconds") }),
      ...(values.route === undefined ? {} : { route: parseRoute(values.route) }),
    }
  throw new Error("missing or extra arguments")
}
