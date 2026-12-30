import {
  MANUZZI_ACCESS,
  MANUZZI_DUGOUTS,
  MANUZZI_JOINS,
  MANUZZI_RECESS,
  MANUZZI_STANDS,
  MANUZZI_TOWERS,
  MASINI_STEP,
  manuzziBays,
  manuzziCorner,
  manuzziFencePoint,
  manuzziFenceRuns,
  manuzziNet,
  manuzziPoint,
  manuzziSideDepth,
  manuzziStair,
  manuzziStandPoint,
  masiniPoint,
} from "../sim/map/cesena-access.ts"
import type { Area, Barrier, Poi } from "../sim/map/index.ts"
import { VERDI_STEPS, verdiStepPoint } from "../sim/map/verdi-steps.ts"
import { closed, lineVertices, ringOf } from "./features.ts"
import {
  along,
  arcLengths,
  centroid,
  flatRing,
  type P,
  r1,
  signedArea,
  toLocal,
} from "./geometry.ts"
import { assembleRings, type Osm, type OsmWay } from "./osm.ts"
import { inPlay } from "./play-area.ts"

export const ROCCA = "1083815"
const PIAZZA = "23578035",
  MANUZZI = "124108183",
  AGUSELLI = "270556045"

/** Names for Piazza Aguselli's two pinned, unnamed public parking areas. */
export const cesenaAreaNames = new Map([
  [AGUSELLI, "Piazza Aguselli"],
  ["270556043", "Piazza Aguselli"],
])

// Regione Emilia-Romagna, DBTR Unità volumetrica (UVL_GPG), CC BY 4.0. Matched
// through the UVL WMS against the pinned OSM footprints; the Rocca's rings are
// identified by their member nodes, not by their order in the relation.
const ROCCA_HEIGHTS = [
  { node: "828192091", height: 7.85, record: "9e646d06-f105-48b0-a964-0811daabf76f" },
  { node: "828192056", height: 18.01, record: "a4bf80e2-7caf-4516-8d1c-3c3740224549" },
]
const STATION = { way: "185180766", height: 4.38, record: "7b07a970-4679-4f0f-92e5-e1513eca4ad3" }
const ROOFS = [
  { way: "124108196", base: 30.7, height: 10.24, record: "ee0c84b8-7fbd-48ad-a24a-20f0976893d7" },
  { way: "185186329", base: 30.8, height: 17.47, record: "7e7cd8f5-fc5d-4aa8-b4f4-63e7c8e6251d" },
]

/** Surveyed height where an OSM building matches a DBTR unit. */
export const cesenaHeight = (id: string, nodes: ReadonlyArray<string>): number | undefined =>
  id === STATION.way
    ? STATION.height
    : id === ROCCA
      ? ROCCA_HEIGHTS.find(({ node }) => nodes.includes(node))?.height
      : undefined

const wayRing = (osm: Osm, way: OsmWay): Array<number> => {
  const ring = closed(way) ? flatRing(ringOf(osm, way.nds), true) : undefined
  if (ring === undefined) throw new Error(`Cesena site way ${way.id} needs a closed outline`)
  return ring
}

const barrier = (kind: string, ...points: ReadonlyArray<P>): Barrier => ({
  kind,
  pts: points.flatMap((p) => p.map(r1)),
})

const standWalls = (): Array<Barrier> => {
  const { jamb, depth } = MANUZZI_RECESS
  const walls = MANUZZI_STANDS.flatMap((stand) => {
    const { from, to, first, back } = stand
    const stair = manuzziStair(stand)
    const p = (s: number, t: number) => manuzziStandPoint(stand, s, t)
    const rear = (side: -1 | 1) =>
      manuzziBays(stand).flatMap(({ a, b, entrance }) => {
        if ((side < 0 && b > stair.a) || (side > 0 && a < stair.b)) return []
        return entrance
          ? [
              p(a + jamb, back),
              p(a + jamb, back - depth),
              p(b - jamb, back - depth),
              p(b - jamb, back),
              p(b, back),
            ]
          : [p(b, back)]
      })
    const outer = back + stair.width
    const side = (along: number, sign: -1 | 1) => {
      const depth = manuzziSideDepth(stand, sign)
      return depth > first ? [barrier("wall", p(along, first), p(along, depth))] : []
    }
    return [
      barrier("wall", p(stair.a, back), ...rear(-1).toReversed(), p(from, back)),
      barrier("wall", ...rear(1).toReversed(), p(stair.b, back)),
      barrier("wall", p(from, first), p(to, first)),
      ...side(from, -1),
      ...side(to, 1),
      barrier("wall", p(stair.start, outer), p(stair.b, outer), p(stair.b, back)),
      barrier("guard_rail", p(stair.start, back), p(stair.start, outer)),
    ]
  })
  for (const join of MANUZZI_JOINS)
    walls.push(
      barrier("wall", ...manuzziCorner(join, join.first).slice(0, 2)),
      barrier("wall", ...manuzziCorner(join, join.back)),
      barrier("wall", ...manuzziNet(join.end.sign).map(([u, v]) => manuzziPoint(u, v))),
    )
  for (const { u, v, half, wide } of MANUZZI_DUGOUTS) {
    const p = (side: number, end: number) => manuzziPoint(u + (side * wide) / 2, v + end * half)
    walls.push(
      barrier("wall", p(1, -1), p(-1, -1), p(-1, 1), p(1, 1)),
      barrier("guard_rail", p(1, -1), p(1, 1)),
    )
  }
  for (const {
    xy: [x, y],
  } of MANUZZI_TOWERS)
    walls.push(
      barrier(
        "wall",
        [x - 0.6, y - 0.6],
        [x + 0.6, y - 0.6],
        [x + 0.6, y + 0.6],
        [x - 0.6, y + 0.6],
        [x - 0.6, y - 0.6],
      ),
    )
  return walls
}

const verdiWalls = (): Array<Barrier> => {
  const { foot, end, inner, outer } = VERDI_STEPS
  const p = verdiStepPoint
  return [
    barrier("wall", p(foot, outer), p(end, outer), p(end, inner), p(foot, inner)),
    barrier("guard_rail", p(foot, inner), p(foot, outer)),
  ]
}

/** The city sites' labels and surveyed surfaces, on the pinned OSM geometry. */
export const cesenaSites = (
  osm: Osm,
): { areas: Array<Area>; pois: Array<Poi>; barriers: Array<Barrier> } => {
  const way = (id: string) => {
    const w = osm.ways.get(id)
    if (w === undefined) throw new Error(`Missing Cesena site way ${id}`)
    return w
  }
  const pois: Array<Poi> = []
  const label = (id: string, name: string | undefined, [x, y]: P) => {
    if (name === undefined || !inPlay(x, y)) throw new Error(`Invalid Cesena site label ${id}`)
    // Keep the ordinary OSM POI at its positive id and with its original kind.
    pois.push({ id: -Number(id), kind: "landmark=site", name, x: r1(x), y: r1(y) })
    return name
  }
  for (const id of ["255368379", "827592490", "539508367"]) {
    const n = osm.nodes.get(id)
    if (n === undefined) throw new Error(`Missing Cesena site node ${id}`)
    const name =
      id === "827592490" ? "Stazione di Cesena" : id === "539508367" ? "Teatro Verdi" : n.tags.name
    label(id, name, toLocal(n.lat, n.lon))
  }
  for (const id of [ROCCA, "2468872"]) {
    const rel = osm.relations.get(id)
    if (rel === undefined) throw new Error(`Missing Cesena site relation ${id}`)
    const outer = assembleRings(osm, rel, "outer")
      .map((nodes) => ringOf(osm, nodes))
      .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))[0]
    const ring = outer === undefined ? undefined : flatRing(outer, true)
    if (ring === undefined) throw new Error(`Cesena site relation ${id} needs an outer ring`)
    label(id, rel.tags.name, centroid(ring))
  }
  const piazza = way(PIAZZA),
    piazzaRing = wayRing(osm, piazza),
    fountain = way("354608075"),
    stadium = way(MANUZZI),
    bridge = way("219319938"),
    line = lineVertices(osm, bridge.nds)
  const squareName = label(PIAZZA, piazza.tags.name, centroid(piazzaRing)),
    stadiumName = label(MANUZZI, stadium.tags.name, centroid(wayRing(osm, stadium))),
    [fx, fy] = centroid(wayRing(osm, fountain))
  label(fountain.id, fountain.tags.name, [fx, fy])
  const step = MASINI_STEP.flatMap(([u, v]) => masiniPoint(r1(fx), r1(fy), u, v).map(r1))
  const bonci = way("153197925")
  label(bonci.id, bonci.tags.name, centroid(wayRing(osm, bonci)))
  for (const id of cesenaAreaNames.keys())
    if (way(id).tags.amenity !== "parking") throw new Error(`Cesena site way ${id} is not parking`)
  label(AGUSELLI, "Parcheggio Piazza Aguselli", centroid(wayRing(osm, way(AGUSELLI))))
  if (line.length < 2) throw new Error(`Cesena site bridge ${bridge.id} needs a centreline`)
  const s = arcLengths(line),
    middle = s.at(-1)! / 2
  label(bridge.id, bridge.tags.name, [
    along(
      s,
      line.map(({ x }) => x),
      middle,
    ),
    along(
      s,
      line.map(({ y }) => y),
      middle,
    ),
  ])
  if (piazza.tags.place !== "square" || piazza.tags.surface !== "unhewn_cobblestone")
    throw new Error(`Cesena site way ${PIAZZA} needs its stone-paved square tags`)
  return {
    pois,
    barriers: [
      { kind: "wall", pts: [...step, step[0]!, step[1]!] },
      ...MANUZZI_ACCESS.flatMap((side) =>
        manuzziFenceRuns(side).map(([a, b]) =>
          barrier("wall", manuzziFencePoint(side, a), manuzziFencePoint(side, b)),
        ),
      ),
      ...standWalls(),
      ...verdiWalls(),
    ],
    areas: [
      { kind: "paved", name: squareName, rings: [piazzaRing] },
      ...ROOFS.map(({ way: id, base, height }) => {
        const roof = way(id)
        if (roof.tags.building !== "roof") throw new Error(`Cesena site way ${id} is not a roof`)
        return {
          kind: "roof",
          name: stadiumName,
          level: r1(base + height),
          rings: [wayRing(osm, roof)],
        }
      }),
    ],
  }
}
