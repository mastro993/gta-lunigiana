/**
 * Each type's recipe, and what a building is given inside it: its roof and its colours, by its id
 * alone (an annex's by its house's), so it looks the same in every tile, chunk and session.
 *
 * @module render/buildings/recipes
 */
import type { BuildingType } from "../../sim/map/building-types.ts"
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { eaveOf } from "./facades.ts"
import { HISTORIC, LOCAL, slabShare } from "./historic.ts"
import { HOMES, SEASIDE } from "./homes.ts"
import { type Choice, FLAT, type Look, PAVED, type Recipe, SLABS, WOOD } from "./materials.ts"
import { PUBLIC } from "./public.ts"
import { flatRoof, type Roof, roofOf } from "./roofs.ts"
import { RURAL } from "./rural.ts"
import { towardSea } from "./seaside.ts"

const RECIPES: Record<BuildingType, Recipe> = {
  ...HISTORIC,
  ...LOCAL,
  ...HOMES,
  ...PUBLIC,
  ...RURAL,
}
const BY_THE_SEA: Partial<Record<BuildingType, Recipe>> = SEASIDE

/** The recipe of `b`: its type's, or by the sea the one its type has there. */
const recipeOf = ({ type, outer }: Building): Recipe => {
  const recipe = BY_THE_SEA[type]
  return recipe !== undefined && towardSea(outer[0]!, outer[1]!) !== undefined
    ? recipe
    : RECIPES[type]
}

/** What a building's id draws, each apart from the others. */
const DRAW = {
  form: 1,
  cover: 2,
  wall: 3,
  shutter: 4,
  slab: 5,
  chimneys: 6,
  arched: 7,
  stairs: 8,
  portico: 9,
  loggia: 10,
  rollers: 11,
  garage: 12,
  terrace: 13,
  balconies: 14,
} as const

/** How far the colours of a building out of use dull toward bare stone. */
const DULLED = 0.4
const dulled = (hex: number): number =>
  [16, 8, 0].reduce(
    (sum, shift) => {
      const from = (hex >> shift) & 0xff,
        to = (PALETTE.stoneMid >> shift) & 0xff
      return sum | (Math.round(from + (to - from) * DULLED) << shift)
    },
    // Still made of what it was.
    hex & ~0xffffff,
  )

/** The look of `b`: what its recipe gives its id. */
export const lookOf = (b: Building): Look => {
  const {
      roof: roofing,
      walls,
      shutters = WOOD,
      door = PALETTE.woodBrown,
      details = {},
    } = recipeOf(b),
    id = b.annexOf ?? b.id,
    draw = <T>(from: Choice<T>, salt: number): T =>
      from[Math.floor(hash01(id, salt) * from.length)]!,
    eave = eaveOf(b),
    height = eave - yOf(b.z0),
    worn = b.disused === true ? dulled : (hex: number) => hex
  let roof: Roof,
    cover = FLAT
  if (roofing.forms === undefined) {
    roof = flatRoof(height, roofing.sunk)
    cover = roofing.floors ?? FLAT
  } else {
    roof = roofOf(b, draw(roofing.forms, DRAW.form), roofing, height)
    // An outline hipped all round counts among the flat roofs a terrace is drawn for, and is flat under one.
    if (roof.form === "skeleton" && hash01(id, DRAW.terrace) < (details.terrace ?? 0))
      roof = flatRoof(height)
    const slabs =
      roofing.slabs === true && hash01(id, DRAW.slab) < slabShare(b.outer[0]!, b.outer[1]!)
    if (roof.form !== "flat") cover = slabs ? SLABS : roofing.covers
  }
  const terrace = roof.form === "flat" && hash01(id, DRAW.terrace) < (details.terrace ?? 0),
    rollers = hash01(id, DRAW.rollers) < (details.rollers ?? 0),
    balconies = details.balconies && draw(details.balconies, DRAW.balconies)
  if (terrace) cover = PAVED
  return {
    eave,
    roof,
    roofHex: worn(draw(cover, DRAW.cover)),
    wallHex: worn(draw(walls, DRAW.wall)),
    shutterHex: worn(rollers ? PALETTE.rollerShutter : draw(shutters, DRAW.shutter)),
    doorHex: worn(door),
    details,
    chimneys: details.chimneys === undefined ? 0 : draw(details.chimneys, DRAW.chimneys),
    // An annex of a house has its own door and walls, so its own draws.
    arched: hash01(b.id, DRAW.arched) < (details.arched ?? 0),
    stairs: hash01(b.id, DRAW.stairs) < (details.stairs ?? 0),
    belfry: details.belfry === true && !(details.battlements === true && roof.form === "flat"),
    portico: hash01(b.id, DRAW.portico) < (details.portico ?? 0),
    balconies: balconies && { ...balconies, rail: worn(balconies.rail) },
    rollers,
    garage: hash01(b.id, DRAW.garage) < (details.garage ?? 0),
    terrace,
    loggia: hash01(b.id, DRAW.loggia) < (details.loggia ?? 0),
  }
}

/** Render y of the top of a building's walls and roof, its ridge or its parapet's: what stands over it (a chimney, a merlon, a cross, a church front's gable) is too slim to hide anyone from the camera. */
export const topOf = (b: Building): number => {
  const { eave, roof } = lookOf(b)
  return eave + roof.rise
}
