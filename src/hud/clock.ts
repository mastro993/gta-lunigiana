/**
 * The HUD's clock and weather readout: Rome's wall-clock time as a 24-hour "HH:MM", and the weather
 * where the player stands as an icon, with its Italian word for screen readers, and the air's
 * temperature there ("9°"). Pure functions of the SkyView
 * model and a position, through the sim's own `conditionsAt` and `describeWeather`, so the HUD
 * reads the weather as the physics and the sound do.
 *
 * @module hud/clock
 */
import type { SkyViewModel } from "../sim/index.ts"
import { SUNRISE_ELEVATION, sunOver } from "../sim/sky/day.ts"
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

/** Each weather icon's shape, one filled SVG path in a 16 × 16 box: the minimap's corner shows it white with a dark outline. */
export const WEATHER_ICONS = {
  sun: "M8 4.6a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8ZM12.9 8.8L15.3 8.8L15.3 7.2L12.9 7.2ZM10.9 12L12.6 13.7L13.7 12.6L12 10.9ZM7.2 12.9L7.2 15.3L8.8 15.3L8.8 12.9ZM4 10.9L2.3 12.6L3.4 13.7L5.1 12ZM3.1 7.2L0.7 7.2L0.7 8.8L3.1 8.8ZM5.1 4L3.4 2.3L2.3 3.4L4 5.1ZM8.8 3.1L8.8 0.7L7.2 0.7L7.2 3.1ZM12 5.1L13.7 3.4L12.6 2.3L10.9 4Z",
  moon: "M9.6 1.4a6.8 6.8 0 1 0 5 9.6a5.6 5.6 0 0 1-5-9.6Z",
  cloud: "M4.2 13a3.2 3.2 0 0 1-.3-6.4a4.3 4.3 0 0 1 8.2-.9a3.7 3.7 0 0 1-.2 7.3Z",
  rain: "M4.2 9.6a3.2 3.2 0 0 1-.3-6.4a4.3 4.3 0 0 1 8.2-.9a3.7 3.7 0 0 1-.2 7.3ZM4.4 11.2L6 11.2L4.8 15.2L3.2 15.2ZM7.8 11.2L9.4 11.2L8.2 15.2L6.6 15.2ZM11.2 11.2L12.8 11.2L11.6 15.2L10 15.2Z",
  snow: "M7.2 8L7.2 15L8.8 15L8.8 8ZM7.6 12.5L9.6 14.1L10.4 13.2L8.4 11.5ZM7.6 11.5L5.6 13.2L6.4 14.1L8.4 12.5ZM7.6 7.4L1.6 10.9L2.3 12.1L8.4 8.6ZM3.9 9.9L3.5 12.5L4.7 12.7L5.1 10.1ZM4.7 9.4L2.3 8.5L1.9 9.7L4.3 10.6ZM8.4 7.4L2.3 3.9L1.6 5.1L7.6 8.6ZM4.3 5.4L1.9 6.3L2.3 7.5L4.7 6.6ZM5.1 5.9L4.7 3.3L3.5 3.5L3.9 6.1ZM8.8 8L8.8 1L7.2 1L7.2 8ZM8.4 3.5L6.4 1.9L5.6 2.8L7.6 4.5ZM8.4 4.5L10.4 2.8L9.6 1.9L7.6 3.5ZM8.4 8.6L14.4 5.1L13.7 3.9L7.6 7.4ZM12.1 6.1L12.5 3.5L11.3 3.3L10.9 5.9ZM11.3 6.6L13.7 7.5L14.1 6.3L11.7 5.4ZM7.6 8.6L13.7 12.1L14.4 10.9L8.4 7.4ZM11.7 10.6L14.1 9.7L13.7 8.5L11.3 9.4ZM10.9 10.1L11.3 12.7L12.5 12.5L12.1 9.9Z",
} as const
/** A weather icon. */
type WeatherIcon = keyof typeof WEATHER_ICONS

/** The icon for the sim's weather `word`: the sun, or the moon by night, where the sky is mostly clear; fog is a cloud, sleet snow and a thunderstorm rain. */
const iconFor = (word: WeatherWord, night: boolean): WeatherIcon => {
  if (word === "Clear" || word === "Fair") return night ? "moon" : "sun"
  if (word === "Snow" || word === "Sleet") return "snow"
  return word === "Drizzle" || word === "Rain" || word === "Storm" ? "rain" : "cloud"
}

/** What the weather readout shows: the icon, the Italian word that names it to screen readers, and the temperature. */
export interface WeatherReadout {
  readonly icon: WeatherIcon
  readonly word: string
  readonly temperature: string
}

/** The HUD's weather readout for a player at (x, y) and `z` m a.s.l.: the weather there and the air's temperature, to the whole degree ("9°"). */
export const weatherReadout = (
  sky: Pick<SkyViewModel, "seconds" | "weather">,
  x: number,
  y: number,
  z: number,
): WeatherReadout => {
  const here = conditionsAt(sky.seconds, sky.weather, x, y, z)
  // No icon shows the wind: a windy sky shows its cover.
  const seen = describeWeather({ ...sky.weather, wind: 0 }, here)
  return {
    icon: iconFor(seen, sunOver(sky.seconds).elevation <= SUNRISE_ELEVATION),
    word: ITALIAN[describeWeather(sky.weather, here)],
    temperature: `${Math.round(here.celsius)}°`,
  }
}
