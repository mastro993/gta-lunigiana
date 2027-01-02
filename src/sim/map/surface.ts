/**
 * What a tyre or a foot is on: the road whose carriageway it is deepest inside, by its OSM
 * surface, else the land cover under it (`coverAt`). The tyres grip by it, the sound plays it. The
 * roads come from the tile holding the point (`placeAt`), which holds every one that reaches it.
 *
 * @module map/surface
 */
import { segDist2 } from "../collide.ts"
import { addToBuckets, bucketItems, emptyBuckets } from "./buckets.ts"
import { type Cover, coverAt } from "./cover.ts"
import type { GroundRoad } from "./ground-buckets.ts"
import { boreAt, groundZ, ON_DECK, railDecksOf } from "./ground.ts"
import { MAP, type RoadInfo } from "./index.ts"
import { BORE_KERB, isBored } from "./kinds.ts"
import { RAIL_DECK } from "./rail-decks.ts"
import { derived, type Place, placeAt } from "./tiles.ts"

/** Every surface, as a closed set: road surfaces, stone paving, and the land cover off the road (a beach's sand too). */
const SURFACES = ["asphalt", "stone", "gravel", "dirt", "grass", "leaves", "sand"] as const
/** What a foot or a tyre is on. */
export type Surface = (typeof SURFACES)[number]

/**
 * Off the road, by land cover, as the terrain is painted: green covers are grass (scrub's brush is leaves), grey ones hard
 * (loose stones are gravel; bare rock, quarry floors and village paving are stone), a beach and the sea's floor sand.
 */
const COVER_SURFACE = {
  meadow: "grass",
  forest: "leaves",
  grassland: "grass",
  piste: "grass",
  scrub: "leaves",
  sparse: "gravel",
  scree: "gravel",
  rock: "stone",
  quarry: "stone",
  residential: "grass",
  farmland: "grass",
  farmyard: "dirt",
  vineyard: "grass",
  park: "grass",
  school: "grass",
  cemetery: "gravel",
  pitch: "grass",
  parking: "asphalt",
  industrial: "asphalt",
  paved: "stone",
  platform: "asphalt",
  ruins: "stone",
  pebble: "gravel",
  river: "gravel", // a river polygon's bed, its gravel where the water leaves it
  lake: "dirt", // a lake's silt
  conifer: "leaves", // needle litter
  mixed: "leaves",
  olive: "grass", // the grass between the trees
  sea: "sand", // the sea's floor, and the wet sand of a shore cell above the waterline
  sand: "sand",
} as const satisfies Record<Cover, Surface>

/** What a road's carriageway can be. */
export type RoadSurface = Extract<Surface, "asphalt" | "stone" | "gravel" | "dirt" | "sand">

/** The roads' OSM `surface` values; anything else is asphalt. */
const ROAD_SURFACE: Partial<Record<string, RoadSurface>> = {
  asphalt: "asphalt",
  paved: "asphalt",
  concrete: "asphalt",
  cement: "asphalt",
  cobblestone: "stone",
  sett: "stone",
  paving_stones: "stone",
  pebblestone: "stone",
  unhewn_cobblestone: "stone",
  stone: "stone",
  rock: "stone",
  gravel: "gravel",
  fine_gravel: "gravel",
  compacted: "gravel",
  dirt: "dirt",
  ground: "dirt",
  earth: "dirt",
  unpaved: "dirt",
  mud: "dirt",
  grass: "dirt",
  sterrato: "dirt", // Italian for a dirt road
  bosco: "dirt", // a wood's floor
  undergrowth: "dirt",
  sand: "sand", // the paths across a beach
}

/** What `road`'s carriageway is, by its OSM surface. */
export const roadSurface = (road: Pick<RoadInfo, "surface">): RoadSurface =>
  ROAD_SURFACE[road.surface] ?? "asphalt"

/** A foot or a wheel this far past a carriageway's edge is still on the road, m. */
const VERGE = 0.5

/** A bridge deck or tunnel farther than this (m) from the asked level is not the one underfoot. */
const OFF_LEVEL = 1

/** Bucket side of the roads' broad phase, m. */
const CELL = 32

/** Road `id` of `MAP.roads`, or past its last a rail bridge's deck (`railDecksOf`). */
const roadOf = (id: number): Pick<RoadInfo, "w" | "surface" | "bridge" | "tunnel" | "passage"> =>
  MAP.roads[id] ?? RAIL_DECK

/**
 * A place's road and rail deck segments (flat ax, ay, bx, by), each one's road (`roadOf`) and the
 * profile at its ends, in 32 m buckets (of segment indices) by its box out to its verge, or a road
 * tunnel's out to its bore's walls: by road then vertex, as the whole map's broad phase visited a
 * point's candidates. Built on a place's first use.
 */
const roadsOf = derived((place: Place) => {
  const segs: Array<number> = [],
    road: Array<number> = [],
    z: Array<number> = [],
    near = emptyBuckets<number>(CELL)
  const { ids, items } = place.vectors.roads
  const add = (id: number, { pts, z: profile }: Pick<GroundRoad, "pts" | "z">) => {
    const info = roadOf(id),
      reach = info.w / 2 + (isBored(info) ? BORE_KERB : VERGE)
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i]!,
        ay = pts[i + 1]!,
        bx = pts[i + 2]!,
        by = pts[i + 3]!
      addToBuckets(
        near,
        road.length,
        Math.min(ax, bx) - reach,
        Math.min(ay, by) - reach,
        Math.max(ax, bx) + reach,
        Math.max(ay, by) + reach,
      )
      segs.push(ax, ay, bx, by)
      road.push(id)
      z.push(profile[i / 2]!, profile[i / 2 + 1]!)
    }
  }
  ids.forEach((id, n) => add(id, items[n]!))
  for (const deck of railDecksOf(place)) add(deck.index, deck)
  return { segs, road, z, near }
})

/**
 * What a foot or a tyre at (x, y) is on: the road whose carriageway it is deepest inside, else the land cover. Given the elevation it
 * stands at (`level`, m a.s.l.), a bridge deck or tunnel not at that level is not underfoot: the hillside over a tunnel is its cover,
 * the river bank under a deck its own. A rail bridge's deck is its ballast. On a road tunnel's floor (where `groundZ` stands an actor at that level in its bore,
 * `boreAt`) it is the tunnel's road out to the walls, past the verge too, never what lies on the hill above. Of equally deep ones,
 * the last in the whole map's order (by road, then segment).
 */
export const surfaceAt = (x: number, y: number, level?: number): Surface => {
  const { segs, road, z, near } = roadsOf(placeAt(x, y)),
    floor = level === undefined ? undefined : boreAt(x, y, level)?.floor,
    inBore = floor !== undefined && Math.abs(groundZ(x, y, level) - floor) < ON_DECK,
    at = inBore ? floor : level
  // On a bore's floor, the tunnel's road the point lies deepest in, however far past its verge.
  let deepest = inBore ? -Infinity : 0,
    on: ReturnType<typeof roadOf> | undefined
  for (const i of bucketItems(near, Math.floor(x / CELL), Math.floor(y / CELL))) {
    const r = roadOf(road[i]!)
    if (inBore && !isBored(r)) continue
    const { d2, t } = segDist2(
      x,
      y,
      segs[4 * i]!,
      segs[4 * i + 1]!,
      segs[4 * i + 2]!,
      segs[4 * i + 3]!,
    )
    if (
      at !== undefined &&
      (r.bridge === true || r.tunnel === true) &&
      Math.abs(z[2 * i]! + (z[2 * i + 1]! - z[2 * i]!) * t - at) > OFF_LEVEL
    )
      continue
    const depth = r.w / 2 + VERGE - Math.sqrt(d2)
    if (depth >= deepest) [deepest, on] = [depth, r]
  }
  return on === undefined ? COVER_SURFACE[coverAt(x, y)] : roadSurface(on)
}
