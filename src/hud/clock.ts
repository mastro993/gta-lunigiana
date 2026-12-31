/**
 * The HUD's clock and weather readout: Rome's wall-clock time as a 24-hour "HH:MM", and the weather
 * where the player stands as a word, Italian with the English beside it as the HUD's other labels
 * read, and the air's temperature there ("Pioggia rain · 9 °C"). Pure functions of the SkyView
 * model and a position, through the sim's own `conditionsAt` and `describeWeather`, so the HUD
 * reads the weather as the physics and the sound do.
 *
 * @module hud/clock
 */
import type { SkyViewModel } from "../sim/index.ts"
import { conditionsAt } from "../sim/sky/local.ts"
import { describeWeather, type WeatherWord } from "../sim/sky/readout.ts"

/** The time of day `secondOfDay` seconds after midnight as a 24-hour "HH:MM", the minutes cut as a clock cuts them. */
export const clockText = (secondOfDay: number): string => {
  const minutes = Math.floor(secondOfDay / 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

/**
 * Each of the sim's weather words as an Italian forecast names it: the words of the Aeronautica
 * Militare's and the regional ARPA services' symbol legends.
 */
const ITALIAN = {
  Clear: "Sereno",
  Fair: "Poco nuvoloso",
  Cloudy: "Nuvoloso",
  Overcast: "Coperto",
  Fog: "Nebbia",
  Drizzle: "Pioviggine",
  Rain: "Pioggia",
  Sleet: "Pioggia e neve",
  Snow: "Neve",
  Storm: "Temporale",
  Windy: "Ventoso",
} as const satisfies Record<WeatherWord, string>

/** What the weather readout shows: the Italian word, the sim's English one in small type beside it, and the temperature. */
export interface WeatherReadout {
  readonly word: string
  readonly english: string
  readonly temperature: string
}

/** The HUD's weather readout for a player at (x, y) and `z` m a.s.l.: the words for the weather there and the air's temperature, to the whole degree ("9 °C"). */
export const weatherReadout = (
  sky: Pick<SkyViewModel, "seconds" | "weather">,
  x: number,
  y: number,
  z: number,
): WeatherReadout => {
  const here = conditionsAt(sky.seconds, sky.weather, x, y, z),
    word = describeWeather(sky.weather, here)
  return {
    word: ITALIAN[word],
    english: word.toLowerCase(),
    temperature: `${Math.round(here.celsius)} °C`,
  }
}
