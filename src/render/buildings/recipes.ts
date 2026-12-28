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
import { cesenaLook, cesenaTop, stationEnvelope } from "./cesena-landmarks.ts"
import { theaterLook, theaterTop } from "./cesena-theaters.ts"
import { eaveOf } from "./facades.ts"
import { HISTORIC, slabShare } from "./historic.ts"
import { HOMES } from "./homes.ts"
import { type Choice, FLAT, type Recipe, SLABS, WOOD } from "./materials.ts"
import { PUBLIC } from "./public.ts"
import { flatRoof, type Roof, roofOf } from "./roofs.ts"
import { RURAL } from "./rural.ts"

const RECIPES: Record<BuildingType, Recipe> = { ...HISTORIC, ...HOMES, ...PUBLIC, ...RURAL }

/** What a building's id draws, each apart from the others. */
const DRAW = { form: 1, cover: 2, wall: 3, shutter: 4, slab: 5 } as const

/** How one building is drawn. */
export interface Look {
  /** Render y of its eaves. */
  readonly eave: number
  readonly roof: Roof
  readonly roofHex: number
  readonly wallHex: number
  readonly shutterHex: number
  readonly doorHex: number
}

/** How far the colours of a building out of use dull toward bare stone. */
const DULLED = 0.4
const dulled = (hex: number): number =>
  [16, 8, 0].reduce((sum, shift) => {
    const from = (hex >> shift) & 0xff,
      to = (PALETTE.stoneMid >> shift) & 0xff
    return sum | (Math.round(from + (to - from) * DULLED) << shift)
  }, 0)

/** The look of `b`: what its recipe gives its id. */
export const lookOf = (building: Building): Look => {
  const b = stationEnvelope(building)
  const { roof: roofing, walls, shutters = WOOD, door = PALETTE.woodBrown } = RECIPES[b.type],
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
    const slabs =
      roofing.slabs === true && hash01(id, DRAW.slab) < slabShare(b.outer[0]!, b.outer[1]!)
    if (roof.form !== "flat") cover = slabs ? SLABS : roofing.covers
  }
  return theaterLook(
    b,
    cesenaLook(b, {
      eave,
      roof,
      roofHex: worn(draw(cover, DRAW.cover)),
      wallHex: worn(draw(walls, DRAW.wall)),
      shutterHex: worn(draw(shutters, DRAW.shutter)),
      doorHex: worn(door),
    }),
  )
}

/** Render y of a building's highest point: its ridge, or its parapet's top. */
export const topOf = (b: Building): number => {
  const look = lookOf(b)
  return theaterTop(b, look, cesenaTop(b, look))
}
