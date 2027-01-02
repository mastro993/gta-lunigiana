/**
 * Roads and rivers as pieces the streamed world draws chunk by chunk: ribbons along their
 * polylines (render/ribbons), densified so they follow the terrain facets, in the decal layer and
 * rivers in the water layer, the decks under road bridges and the bores round road tunnels
 * (render/bores). Each is made from one road or river whole, as the map tiles hold them
 * (render/pieces). The track is in render/rail.
 *
 * @module render/lines
 */
import { ROAD_LIFT } from "../sim/map/ground.ts"
import {
  DECK_SLAB,
  LANE,
  roadClassOf,
  type Road,
  type RoadClass,
  type RoadInfo,
  shoulderOf,
  type Water,
} from "../sim/map/index.ts"
import { isBored, isDrivable, reachOf } from "../sim/map/kinds.ts"
import { isConcrete } from "../sim/map/supports.ts"
import { type RoadSurface, roadSurface } from "../sim/map/surface.ts"
import { channelOf } from "../sim/water/channel.ts"
import { borePiece } from "./bores.ts"
import type { Flowing, Piece, SinkAt } from "./geometry.ts"
import { surfaceY, yOf } from "./ground.ts"
import { bare, CODE, made } from "./material-code.ts"
import { PALETTE } from "./palette.ts"
import { RAILING, type Railings, railingsAlong, THICK, unbroken } from "./railings.ts"
import { prism, type RibbonSpec, strips, throughApron } from "./ribbons.ts"
import { drawSupports, type Held } from "./supports.ts"
import { isThrown } from "./thrown.ts"
import { underPanel } from "./track-index.ts"
import { inPool } from "./water.ts"

/** Deck slab under segments k0..k1 of a bridge and a low railing along each side where `railings` stand, its ends closed. */
const bridge = (
  at: SinkAt,
  { pts, y, width, hex }: Held,
  railings: Railings,
  k0: number,
  k1: number,
): void => {
  const { depth, margin } = DECK_SLAB
  for (let k = 2 * k0; k <= 2 * k1 && k + 3 < pts.length; k += 2) {
    const ax = pts[k]!,
      ay = pts[k + 1]!,
      bx = pts[k + 2]!,
      by = pts[k + 3]!
    const tris = at((ax + bx) / 2, (ay + by) / 2).solid
    const ya = y(k / 2),
      yb = y(k / 2 + 1)
    prism(tris, ax, ay, ya, bx, by, yb, 0, width + 2 * margin, -depth, -0.05, hex)
    /** The point `t` of the way along the segment, and its deck's top: the ends' own at either end. */
    const point = (t: number): readonly [number, number, number] =>
      t === 1 ? [bx, by, yb] : [ax + (bx - ax) * t, ay + (by - ay) * t, ya + (yb - ya) * t]
    for (const side of [-1, 1] as const)
      for (const [from, to] of railings(k / 2, side))
        prism(
          tris,
          ...point(from),
          ...point(to),
          side * (width / 2 + RAILING),
          THICK,
          -0.1,
          0.8,
          hex,
        )
  }
}

/** A road's colour and material by what its tyres and feet are on (`roadSurface`); asphalt by its class. */
const SURFACE_HEX: Record<Exclude<RoadSurface, "asphalt">, number> = {
  stone: made(CODE.paving, PALETTE.cobbleDark),
  gravel: made(CODE.gravel, PALETTE.stoneLight),
  dirt: made(CODE.earth, PALETTE.dirtTrack),
  sand: made(CODE.earth, PALETTE.sand),
}

/**
 * What a road is drawn as, its colour with its material code (`made`), as the surface the sim reads it as (`roadSurface`), so what a player sees is
 * what the tyres and the steps feel. A flight of steps is stone, as an untagged one (the build's
 * `unpaved`) is drawn, unless OSM tags its treads soft ground.
 */
const roadMade = (road: RoadInfo): number => {
  const cls = roadClassOf(road),
    surface = roadSurface(road)
  const soft = surface === "dirt" || surface === "sand"
  if (cls === "steps" && (!soft || road.surface === "unpaved"))
    return made(CODE.paving, PALETTE.stoneLight)
  if (surface !== "asphalt") return SURFACE_HEX[surface]
  return made(
    CODE.asphalt,
    cls === "service" || cls === "track" || cls === "path" ? PALETTE.asphaltWorn : PALETTE.asphalt,
  )
}

/** The colour of a road (`roadMade`), as the minimap draws it too. */
export const roadHex = (road: RoadInfo): number => bare(roadMade(road))

/** The classes with painted lines: the main and provincial roads. */
const MARKED: ReadonlySet<RoadClass> = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
])

/** Old masonry for small and historic bridges and tunnels' portals, concrete for the main, provincial and unclassified roads'. */
export const bridgeHex = (road: RoadInfo): number =>
  isConcrete(roadClassOf(road))
    ? made(CODE.plaster, PALETTE.plasterGrey)
    : made(CODE.stone, PALETTE.stoneMid)

/**
 * The white lines painted along a main road, m right of its centreline (drive on the right): a
 * two-way road's dashed centre line; on a oneway carriageway the dashed lines between its LANE-wide
 * lanes, laid from its right edge, and a motorway's solid line along its hard shoulder.
 */
export const roadLines = (
  road: Road,
): Array<{ readonly right: number; readonly dashed: boolean }> => {
  const cls = roadClassOf(road)
  if (!MARKED.has(cls)) return []
  if (road.oneway !== true) return [{ right: 0, dashed: true }]
  const shoulder = shoulderOf(road),
    edge = road.w / 2 - shoulder,
    lanes = Math.floor((road.w - shoulder) / LANE + 1e-9)
  return [
    ...(shoulder > 0 ? [{ right: edge, dashed: false }] : []),
    ...Array.from({ length: Math.max(0, lanes - 1) }, (_, k) => ({
      right: edge - (k + 1) * LANE,
      dashed: true,
    })),
  ]
}

/**
 * A piece drawing bridge `held`'s deck (roads here, the track in rail.ts) and what holds it up (`drawSupports`), with the
 * railings `railed` gives for the segments a chunk draws, or whole ones.
 */
export const deck = (
  held: Held,
  railed: (k0: number, k1: number) => Railings = () => unbroken,
): Piece => ({
  pts: held.pts,
  draw: (at, k0, k1) => {
    bridge(at, held, railed(k0, k1), k0, k1)
    drawSupports(at, held, k0, k1)
  },
})

/**
 * `strips`, less the quads a chunk's build throws away (`isThrown`), which cost it their lines'
 * layers (`layOver`) and rivers' `cover`; but every quad of a ribbon with lines `over` it, as a line
 * in the chunk can lie on a quad of its ribbon in the next.
 */
const cutStrips = (
  line: { readonly pts: ReadonlyArray<number> },
  specs: ReadonlyArray<RibbonSpec>,
): Piece => ({
  pts: line.pts,
  draw: (at, k0, k1) => {
    const lined = specs.some((spec) => spec.over !== undefined)
    const own = specs.map((spec, n) =>
      lined && n === 0
        ? spec
        : {
            ...spec,
            skip: (x: number, y: number) => isThrown(at(x, y)) || spec.skip?.(x, y) === true,
          },
    )
    strips(line, own).draw(at, k0, k1)
  },
})

/** Whether road `road` has a second piece (`roadPieces`): a deck on a bridge, or a bore in a tunnel. */
export const twoPieces = (road: RoadInfo): boolean => road.bridge === true || isBored(road)

/**
 * Road `road`'s pieces: its ribbons (with their painted lines on the main and provincial roads,
 * `roadLines`), then its deck on a bridge or its bore in a tunnel (none through a building
 * passage, under its house). On a deck or in a tunnel the ribbons follow the road's profile, where
 * the sim stands wheels and feet, under the hill or over the ground; at grade the ribbon lies on the
 * road's surface over the terrain's folds (`drape`) and its lines on it as drawn (`over`).
 */
export const roadPieces = (road: Road): Array<Piece> => {
  const cls = roadClassOf(road),
    lift = ROAD_LIFT[cls],
    lifted = road.bridge === true || road.tunnel === true
  const line = throughApron(road.pts, road.z)
  const specs: Array<RibbonSpec> = [
    {
      ...line,
      width: road.w,
      hex: roadMade(road),
      y: (x, y, z) => surfaceY(z, x, y, lift, lifted),
      profile: lifted,
      ...(lifted ? {} : { drape: true }),
    },
  ]
  for (const { right, dashed } of roadLines(road))
    specs.push({
      ...line,
      width: 0.25,
      hex: PALETTE.marbleWhite,
      offset: -right,
      ...(dashed ? { dash: 3 } : {}),
      y: (x, y, z) => surfaceY(z, x, y, lift + 0.02, lifted),
      profile: lifted,
      ...(lifted ? {} : { over: 0.02 }),
      // Not under a level crossing's panels, which lie as high over the road (render/rail).
      skip: underPanel,
    })
  return [
    cutStrips(line, specs),
    ...(road.bridge === true
      ? [
          deck(
            {
              pts: road.pts,
              y: (k) => yOf(road.z[k]!) + lift,
              width: road.w,
              hex: bridgeHex(road),
              concrete: isConcrete(cls),
              supports: road.supports,
            },
            isDrivable(cls) ? (k0, k1) => railingsAlong(road, k0, k1) : undefined,
          ),
        ]
      : isBored(road)
        ? [borePiece(road)]
        : []),
  ]
}

/**
 * A river or stream: a shallow ribbon over the whole bed, with a deeper channel down the middle of
 * the wide ones, laid flat on the bed (`channelOf`) for the shader to lift to the level the rivers
 * run at; the terrain above that level hides it, so in a spate the water spreads over the gravel.
 * The ribbon stops where a lake or a river polygon holds the water (`render/water`).
 */
export const waterPiece = (w: Water): Piece => {
  const ch = channelOf(w),
    n = w.pts.length / 2
  const flowing = Array.from({ length: n }, (_, i): Flowing => {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1),
      dx = w.pts[2 * b]! - w.pts[2 * a]!,
      dy = w.pts[2 * b + 1]! - w.pts[2 * a + 1]!,
      l = Math.hypot(dx, dy) || 1
    return [ch.stage[i]!, dx / l, dy / l, ch.speed[i]!]
  })
  const line = throughApron(w.pts, Array.from(ch.bed), flowing)
  const spec = { pts: line.pts, z: line.z, flowing: line.along }
  return cutStrips(spec, [
    {
      ...spec,
      width: 2 * reachOf(w),
      hex: PALETTE.waterShallow,
      y: (_x, _y, z) => yOf(z) + 0.02,
      cover: inPool,
    },
    ...(w.w >= 8
      ? [
          {
            ...spec,
            width: w.w * 0.45,
            hex: PALETTE.waterDeep,
            y: (_x: number, _y: number, z: number) => yOf(z) + 0.04,
            cover: inPool,
          },
        ]
      : []),
  ])
}
