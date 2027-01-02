// OSM -> map features in local metres: lines clipped to the play area, areas to the built terrain's
// box; the buildings are building-features.ts's. Terrain-dependent fields are filled later: the
// lines' z by build-terrain.ts, the buildings' z0 by `assembleMap` (assemble-map.ts).
import type { Area, Barrier, BusStop, Poi } from "../sim/map/index.ts"
import {
  type AreaKind,
  isRoadClass,
  laneWidth,
  PLAIN,
  type RoadClass,
  ROADS,
} from "../sim/map/kinds.ts"
import type { Evidence } from "./building-evidence.ts"
import {
  clipRing,
  crossings,
  flatLine,
  flatRing,
  pointInRing,
  r1,
  TERRAIN_BOX,
  toLocal,
  type P,
  type V,
} from "./geometry.ts"
import { OFF_MAP } from "./off-map.ts"
import { assembleRings, type Osm, type OsmWay, type Tags } from "./osm.ts"
import { clipToPlay, inPlay } from "./play-area.ts"
import { REGION } from "./region.ts"
import { turnDownhill } from "./uphill-water.ts"
import { KM_PER_KM2, reaches } from "./water-reaches.ts"
import { measuredSize, upstreamKm, waterSize } from "./water-sizes.ts"

export interface RoadF {
  readonly id: number
  readonly cls: RoadClass
  name?: string
  readonly ref?: string
  w: number
  surface: string
  readonly oneway?: true
  /** A motorway's or trunk road's slip road (OSM `motorway_link`, `trunk_link`), primary by class. */
  readonly ramp?: true
  readonly bridge?: true
  readonly tunnel?: true
  /** A tunnel through a building (OSM `tunnel=building_passage`). */
  readonly passage?: true
  readonly layer?: number
  /** OSM maxheight (m) of an underpass. */
  readonly maxheight?: number
  readonly private: boolean
  /** A pier (OSM `man_made=pier` mapped as a line, shore.ts): a path on a deck over the water, its ends' z by `pierDeck`. */
  readonly pier?: true
  /** A rail bridge's deck, walled as a track's bridge (rail-decks.ts): no road, so none leaves the play area on it. */
  readonly rail?: true
  readonly pts: ReadonlyArray<V>
}
export interface WaterF {
  readonly id: number
  readonly kind: "river" | "stream"
  readonly name?: string
  readonly w: number
  readonly bed: number
  readonly depth: number
  readonly pts: ReadonlyArray<V>
}
/**
 * A `railway=rail` way (or a track only the CTR has, with a negative id) as the build carries it;
 * pieces cut from one way (at bridges, junctions) keep its id.
 */
export interface RailF {
  readonly id: number
  readonly bridge?: true
  readonly tunnel?: true
  /** OSM `maxspeed`, km/h. */
  readonly maxspeed?: number
  /** OSM `layer`, where it tags one: a road on a lower one runs under the track (`underRail`). */
  readonly layer?: number
  readonly pts: ReadonlyArray<V>
}
export interface BuildingF {
  readonly id: number
  readonly name?: string
  /** What the sources say it is, which the classifier reads (building-types.ts). */
  readonly evidence: Evidence
  /** Surveyed or tagged wall height, where there is no plausible surveyed `eave`, m. */
  readonly height?: number
  /** OSM's `building:levels`. */
  readonly levels?: number
  /** Surveyed eave elevation (CTR), m a.s.l. */
  readonly eave?: number
  readonly outer: ReadonlyArray<number>
  readonly holes?: ReadonlyArray<ReadonlyArray<number>>
}

const vertices = (osm: Osm, nds: ReadonlyArray<string>): Array<V> =>
  nds.map((id) => {
    const n = osm.nodes.get(id)!
    const [x, y] = toLocal(n.lat, n.lon)
    return { x, y, id }
  })
/** The nodes of `osm` more than one way runs through, by id. */
const sharedNodes = (() => {
  const of = new WeakMap<Osm, Set<string>>()
  return (osm: Osm): Set<string> => {
    let shared = of.get(osm)
    if (shared !== undefined) return shared
    const seen = new Set<string>()
    shared = new Set()
    for (const w of osm.ways.values())
      for (const id of new Set(w.nds)) (seen.has(id) ? shared : seen).add(id)
    of.set(osm, shared)
    return shared
  }
})()
/**
 * A way's vertices as a line, each on its own 0.1 m point (the grid `flatLine` rounds to): of two
 * nodes in a row on one point, the one another way shares stays, else the first, so a junction
 * keeps the id the road graph, the catchments and the culverts join by. An edit glued four
 * streams' junctions 0.008–0.073 m from their next node (the Torrente Mommio's twice).
 */
export const lineVertices = (osm: Osm, nds: ReadonlyArray<string>): Array<V> => {
  const shared = sharedNodes(osm),
    out: Array<V> = []
  for (const v of vertices(osm, nds)) {
    const last = out.at(-1)
    if (last === undefined || r1(last.x) !== r1(v.x) || r1(last.y) !== r1(v.y)) out.push(v)
    else if (!shared.has(last.id!) && shared.has(v.id!)) out[out.length - 1] = v
  }
  return out
}
/** A closed way's or an assembled ring's nodes (the first repeated last) as an open ring in local metres. */
export const ringOf = (osm: Osm, nds: ReadonlyArray<string>): Array<P> =>
  vertices(osm, nds.slice(0, -1)).map((v) => [v.x, v.y])
/** Whether a way is closed: more than three nodes, its last its first. */
export const closed = (w: OsmWay) => w.nds.length > 3 && w.nds[0] === w.nds.at(-1)
/**
 * Whether tags `t` make a building: a `building` tag, but `no` (none, as `bridge=no` is no bridge)
 * and `roof` (a canopy, open at ground level, which the surveys leave out: ctr.ts).
 */
export const isBuilding = (t: Tags): boolean =>
  t.building !== undefined && t.building !== "no" && t.building !== "roof"

/**
 * OSM highway values folded into a road class: each link into the class below (a slip road is
 * narrower and slower than its road; it keeps its `oneway`), living streets drive like residential
 * streets, footways and pedestrian lanes are walked like paths.
 */
const FOLDED: Readonly<Partial<Record<string, RoadClass>>> = {
  motorway_link: "primary",
  trunk_link: "primary",
  primary_link: "secondary",
  secondary_link: "tertiary",
  tertiary_link: "tertiary",
  living_street: "residential",
  footway: "path",
  pedestrian: "path",
}
const CITY_FOLDED: Readonly<Partial<Record<string, RoadClass>>> = {
  cycleway: "path",
}
const classOf = (t: Tags): RoadClass | undefined => {
  if (t.highway === undefined || t.area === "yes") return undefined // squares are areas
  return isRoadClass(t.highway)
    ? t.highway
    : (FOLDED[t.highway] ?? (REGION.id === "cesena" ? CITY_FOLDED[t.highway] : undefined))
}

/**
 * How the extractors cut a line into pieces: to the play area, for the map (the default), or to
 * what lies beyond it in the built terrain's box (`clipBeyond`), for the trees to keep off.
 */
export type Clip = (pts: ReadonlyArray<V>) => Array<Array<V>>
export const toPlay: Clip = clipToPlay

/** The highways, cut by `clip`, each piece keeping its way's id and tags. */
export const extractRoads = (osm: Osm, clip: Clip = toPlay): Array<RoadF> =>
  [...osm.ways.values()].flatMap((w) => {
    const t = w.tags,
      cls = classOf(t)
    // A platform OSM draws as a line (a `highway=footway` along its edge, Pieve San Lorenzo's) is
    // the platform, not a path beside the track: the map takes the platforms from the CTR's outlines
    // or OSM's areas (`extractAreas`).
    if (cls === undefined || t.railway === "platform") return []
    // OSM implies `oneway` on motorways, their links and roundabouts, drawn in their direction of travel.
    const oneway =
      t.oneway === "yes" ||
      (t.oneway === undefined &&
        (t.highway === "motorway" ||
          t.highway === "motorway_link" ||
          t.junction === "roundabout" ||
          t.junction === "circular"))
    const lanes = parseInt(t.lanes ?? "", 10),
      width = (lanes >= 1 ? laneWidth(cls, lanes) : undefined) ?? ROADS[cls].w
    return clip(lineVertices(osm, w.nds)).map((pts): RoadF => ({
      id: +w.id,
      cls,
      ...(t.name ? { name: t.name } : {}),
      ...(t.ref ? { ref: t.ref } : {}),
      w: width,
      surface: t.surface ?? (ROADS[cls].paved ? "asphalt" : "unpaved"),
      ...(oneway ? { oneway: true } : {}),
      ...(t.highway === "motorway_link" || t.highway === "trunk_link" ? { ramp: true } : {}),
      ...(t.bridge !== undefined && t.bridge !== "no" ? { bridge: true } : {}),
      ...(t.tunnel !== undefined && t.tunnel !== "no" ? { tunnel: true } : {}),
      ...(t.tunnel === "building_passage" ? { passage: true } : {}),
      ...(t.layer ? { layer: +t.layer } : {}),
      ...(t.maxheight !== undefined && !Number.isNaN(parseFloat(t.maxheight))
        ? { maxheight: parseFloat(t.maxheight) }
        : {}),
      private: t.access === "private" || t.access === "no",
      pts,
    }))
  })

/** Median cross-section between mapped riverbanks; missing outlines leave the existing default. */
const mappedRiverWidth = (
  pts: ReadonlyArray<V>,
  banks: ReadonlyArray<ReadonlyArray<V>>,
): number | undefined => {
  const widths: Array<number> = []
  for (let index = 1; index < pts.length; index++) {
    const start = pts[index - 1]!,
      end = pts[index]!
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    if (length < 1) continue
    const x = (start.x + end.x) / 2,
      y = (start.y + end.y) / 2
    const nx = -(end.y - start.y) / length,
      ny = (end.x - start.x) / length
    const section = [
      { x: x - nx * 200, y: y - ny * 200 },
      { x: x + nx * 200, y: y + ny * 200 },
    ]
    for (const bank of banks) {
      const hits = crossings(section, bank)
        .map((hit) => hit.sa)
        .sort((a, b) => a - b)
      for (let hit = 0; hit + 1 < hits.length; hit += 2) {
        const left = hits[hit]!,
          right = hits[hit + 1]!
        if (left <= 200 && right >= 200 && right - left >= 2) widths.push(right - left)
      }
    }
  }
  widths.sort((a, b) => a - b)
  const width = widths[Math.floor(widths.length / 2)]
  return width === undefined ? undefined : r1(width)
}

/**
 * The `waterway` values that are watercourses. A weir's or a dam's way is the structure's crest
 * across the river, which no water runs along: carved as a 2 m stream, it cut a channel along the
 * crest and burned it into the catchments. The weir 1161664525 across the Taverone stepped 0.3 m
 * back up at its middle, and Fivizzano's dam 172651758 ran 24 m along its crest 6.2 m down into the
 * gorge and 1.8 m back up.
 */
export const WATERCOURSES: ReadonlySet<string> = new Set([
  "river",
  "stream",
  "canal",
  "ditch",
  "drain",
])

/**
 * The waterways, cut by `clip`, one drawn up its valley turned round (`turnDownhill`). A stream or a
 * river that drains enough takes its width by reach from its channel in `ground` (`reaches`), but one
 * measured by hand (`measuredSize`), one between banks Cesena's extract draws, and a stream on the
 * plain, where the terrain shows no channel; every other keeps its class (`waterSize`). A culvert is
 * dropped, as a stream crossing a road at grade dips under it (water.ts), but where `open` says it
 * runs in the open: under a bridge the surveys map (`openCulvert` in build-sources.ts). `real` tells
 * where `ground` is the terrain's own, for `turnDownhill`.
 */
export const extractWater = (
  osm: Osm,
  ground: (x: number, y: number) => number,
  clip: Clip = toPlay,
  open: (pts: ReadonlyArray<V>) => boolean = () => false,
  real?: (x: number, y: number) => boolean,
): Array<WaterF> => {
  const banks =
    REGION.id === "cesena"
      ? [
          ...[...osm.ways.values()]
            .filter((way) => isRiverBank(way.tags) && closed(way))
            .map((way) => vertices(osm, way.nds)),
          ...[...osm.relations.values()]
            .filter((relation) => isRiverBank(relation.tags))
            .flatMap((relation) =>
              assembleRings(osm, relation, "outer").map((ring) => vertices(osm, ring)),
            ),
        ]
      : []
  const watercourses = [...osm.ways.values()].filter((w) => WATERCOURSES.has(w.tags.waterway ?? ""))
  const drained = upstreamKm(
      osm,
      watercourses,
      OFF_MAP[REGION.id].map(({ name, at, km2 }) => ({ name, at, km: km2 * KM_PER_KM2 })),
    ),
    shared = sharedNodes(osm),
    byReach = new Set<WaterF>()
  const water = watercourses.flatMap((w) => {
    const t = w.tags
    const kind = t.waterway === "river" ? "river" : "stream"
    const line = lineVertices(osm, w.nds)
    if (t.tunnel === "culvert" && !open(line)) return []
    return clip(line).map((pts): WaterF => {
      const z = pts.reduce((s, p) => s + ground(p.x, p.y), 0) / pts.length
      const mapped = kind === "river" && banks.length > 0 ? mappedRiverWidth(pts, banks) : undefined
      const piece: WaterF = {
        id: +w.id,
        kind,
        ...(t.name ? { name: t.name } : {}),
        ...waterSize(t.name, kind, z, t.waterway),
        ...(mapped === undefined ? {} : { w: mapped, bed: mapped / 2 + 1 }),
        pts,
      }
      if (
        (t.waterway === "river" || (t.waterway === "stream" && z >= PLAIN)) &&
        mapped === undefined &&
        measuredSize(t.name, kind) === undefined
      )
        byReach.add(piece)
      return piece
    })
  })
  return turnDownhill(water, ground, real).flatMap((piece, k) => {
    if (!byReach.has(water[k]!)) return [piece]
    const way = osm.ways.get(String(piece.id))!
    return reaches(
      piece.pts,
      (node) => drained(way, node),
      ground,
      (node) => shared.has(node),
    ).map(({ pts, size }) => ({ ...piece, ...size, pts }))
  })
}

/** `railway=rail` ways cut by `clip`, with their bridge, tunnel, speed-limit and layer tags. */
export const extractRail = (osm: Osm, clip: Clip = toPlay): Array<RailF> =>
  [...osm.ways.values()]
    .filter((w) => w.tags.railway === "rail")
    .flatMap((w) =>
      clip(lineVertices(osm, w.nds)).map((pts): RailF => ({
        id: +w.id,
        ...(w.tags.bridge !== undefined && w.tags.bridge !== "no" ? { bridge: true } : {}),
        ...(w.tags.tunnel !== undefined && w.tags.tunnel !== "no" ? { tunnel: true } : {}),
        ...(/^\d+(\.\d+)?$/.test(w.tags.maxspeed ?? "") ? { maxspeed: +w.tags.maxspeed! } : {}),
        ...(/^-?\d+$/.test(w.tags.layer ?? "") ? { layer: +w.tags.layer! } : {}),
        pts,
      })),
    )

/**
 * The ways OSM maps where a railway's rails are gone (`railway=abandoned` or `razed`), whole: the
 * CTR's track along one is drawn no more (`alongGone` in rail-extra.ts).
 */
export const extractGoneRail = (osm: Osm): Array<Array<V>> =>
  [...osm.ways.values()]
    .filter((w) => w.tags.railway === "abandoned" || w.tags.railway === "razed")
    .map((w) => lineVertices(osm, w.nds))

const LANDUSE = [
  "cemetery",
  "vineyard",
  "farmland",
  "farmyard",
  "industrial",
  "residential",
  "forest",
  "quarry",
] as const satisfies ReadonlyArray<AreaKind>
const landuses: ReadonlySet<string> = new Set(LANDUSE)
const isLanduse = (landuse: string): landuse is (typeof LANDUSE)[number] => landuses.has(landuse)

/** The `water` values of still water; an untagged `natural=water` is still water too. */
const STILL: ReadonlySet<string> = new Set(["lake", "reservoir", "pond", "basin"])

/** Whether OSM draws a river's water as a polygon (its banks): `waterway=riverbank`, or `natural=water` + `water=river`. */
const isRiverBank = (t: Tags): boolean =>
  t.waterway === "riverbank" || (t.natural === "water" && t.water === "river")

/** A lake's surface from its `ele` tag (m, whole decimetres), if it has a number. */
const eleOf = (kind: AreaKind, t: Tags): { readonly level?: number } => {
  const ele = Number.parseFloat(t.ele ?? "")
  return kind === "lake" && Number.isFinite(ele) ? { level: r1(ele) } : {}
}

/**
 * An orchard with no `trees` tag is an olive grove below this, m a.s.l. (its outer ring's mean
 * ground): on the Lunigiana's hills an orchard is most likely olives, higher up a chestnut grove.
 */
const UNTYPED_OLIVES_BELOW = 600

/** The kind of an area tagged `t`; `"orchard"` for an orchard with no `trees` tag, which its height decides (`extractAreas`). */
const areaKind = (t: Tags): AreaKind | "orchard" | undefined => {
  if (t.landuse === "orchard")
    return t.trees === "olive_trees" ? "olive" : t.trees === undefined ? "orchard" : undefined
  if (t.landuse !== undefined && isLanduse(t.landuse)) return t.landuse
  if (t.highway === "pedestrian" && t.area === "yes") return "paved"
  if (t.leisure === "pitch" || t.leisure === "park") return t.leisure
  if (t.amenity === "parking" || t.amenity === "school") return t.amenity
  // A station's platform; OSM tags Aulla Lunigiana's `public_transport=platform` alone, and a bus
  // stop's carries `bus` or `highway` too.
  if (
    t.railway === "platform" ||
    (t.public_transport === "platform" && t.bus === undefined && t.highway === undefined)
  )
    return "platform"
  if (t.historic === "ruins" || t.historic === "archaeological_site") return "ruins"
  if (
    t.natural === "grassland" ||
    t.natural === "fell" ||
    t.landuse === "meadow" ||
    t.landuse === "grass"
  )
    return "grassland"
  if (t.natural === "wood") return "forest"
  if (t.natural === "bare_rock" || t.natural === "rock") return "rock"
  if (isRiverBank(t)) return "river"
  if (t.natural === "water" && (t.water === undefined || STILL.has(t.water))) return "lake"
  if (t.natural === "shingle") return "pebble" // a river's gravel
  if (t.natural === "scree") return "scree" // mostly ravaneti, the quarries' marble waste
  if (t.natural === "scrub" || t.natural === "heath") return "scrub"
  return undefined
}

/**
 * Closed-way areas plus multipolygon relations with an area kind. The OSM file holds every such
 * relation whole (fetch-osm.ts), so its rings assemble even where most members lie outside the
 * play area. Each inner ring goes to the outer ring that contains it. An orchard with no `trees`
 * tag is an olive grove where its outer ring's mean `ground` lies below UNTYPED_OLIVES_BELOW, and
 * no area without `ground`: Lunigiana's build passes its terrain, Cesena's none (Romagna's orchards
 * are its fruit).
 */
export const extractAreas = (osm: Osm, ground?: (x: number, y: number) => number): Array<Area> => {
  const areas: Array<Area> = []
  /** The kind of an area tagged `tagged` with outer ring `ring` (flat). */
  const kindOf = (tagged: AreaKind | "orchard", ring: ReadonlyArray<number>) => {
    if (tagged !== "orchard") return tagged
    if (ground === undefined) return undefined
    let sum = 0
    for (let k = 0; k < ring.length; k += 2) sum += ground(ring[k]!, ring[k + 1]!)
    return sum / (ring.length / 2) < UNTYPED_OLIVES_BELOW ? "olive" : undefined
  }
  // Each named watercourse's vertices, for the untagged water its namesake runs through (`riverOf`).
  const courses = new Map<string, Array<P>>()
  for (const w of osm.ways.values())
    if (WATERCOURSES.has(w.tags.waterway ?? "") && w.tags.name !== undefined)
      courses.set(w.tags.name, [...(courses.get(w.tags.name) ?? []), ...ringOf(osm, w.nds)])
  /**
   * A lake tagged `t`, as `kind`, is its namesake's river polygon when it has no `water=*` and a
   * watercourse of its very name runs through it (a vertex inside `ring`): OSM's lower Calcandola,
   * way 814811500, held as a lake at its lowest edge node dried the stream through it (issue #20).
   */
  const riverOf = (kind: AreaKind | undefined, t: Tags, ring: ReadonlyArray<number>) =>
    kind === "lake" &&
    t.water === undefined &&
    t.name !== undefined &&
    (courses.get(t.name) ?? []).some(([x, y]) => pointInRing(x, y, ring))
      ? "river"
      : kind
  for (const w of osm.ways.values()) {
    const tagged = areaKind(w.tags)
    if (tagged === undefined || isBuilding(w.tags) || !closed(w)) continue
    const ring = flatRing(clipRing(ringOf(osm, w.nds), TERRAIN_BOX), true)
    const kind = ring === undefined ? undefined : riverOf(kindOf(tagged, ring), w.tags, ring)
    if (ring !== undefined && kind !== undefined)
      areas.push({
        kind,
        ...(w.tags.name ? { name: w.tags.name } : {}),
        rings: [ring],
        ...eleOf(kind, w.tags),
      })
  }
  for (const rel of osm.relations.values()) {
    const tagged = areaKind(rel.tags)
    if (rel.tags.type !== "multipolygon" || tagged === undefined || isBuilding(rel.tags)) continue
    const inners = assembleRings(osm, rel, "inner").map((r) => ringOf(osm, r))
    for (const outer of assembleRings(osm, rel, "outer").map((r) => ringOf(osm, r))) {
      const flat = outer.flatMap(([x, y]) => [x, y])
      const ring = flatRing(clipRing(outer, TERRAIN_BOX), true)
      const kind = ring === undefined ? undefined : riverOf(kindOf(tagged, ring), rel.tags, ring)
      if (ring === undefined || kind === undefined) continue
      const holes = inners
        .filter((h) => pointInRing(h[0]![0], h[0]![1], flat))
        .map((h) => flatRing(clipRing(h, TERRAIN_BOX), false))
        .filter((h) => h !== undefined)
      areas.push({
        kind,
        ...(rel.tags.name ? { name: rel.tags.name } : {}),
        rings: [ring, ...holes],
        ...eleOf(kind, rel.tags),
      })
    }
  }
  return areas
}

/** The guard rails and the cliffs in play; the garden walls, fences and hedges are enclosures.ts's, the city walls city-walls.ts's. */
export const extractBarriers = (osm: Osm): Array<Barrier> =>
  [...osm.ways.values()]
    .filter((w) => w.tags.barrier === "guard_rail" || w.tags.natural === "cliff")
    .flatMap((w) =>
      toPlay(lineVertices(osm, w.nds)).map((pts) => ({
        kind: w.tags.natural === "cliff" ? "cliff" : w.tags.barrier!,
        pts: flatLine(pts),
      })),
    )

const POI_KEYS = [
  "amenity",
  "shop",
  "tourism",
  "historic",
  "railway",
  "place",
  "leisure",
  "man_made",
  "natural",
  "highway",
]

/** The `historic` and `tourism` values a named way keeps over its land use, amenity or building. */
const LANDMARKS = new Set(["castle", "manor", "museum", "attraction", "viewpoint"])

/**
 * What a named way is, for its point of interest: first a landmark (`LANDMARKS`) or a shop, which
 * the maps mark with a blip (src/hud/blips.ts), since OSM maps most castles as buildings (21 of
 * Lunigiana's 28 castles are areas, most of them tagged `building=yes` or no building at all);
 * else its area's kind, its amenity, its building or "named".
 */
const wayKind = (t: Tags): string =>
  [t.historic, t.tourism].find((v) => v !== undefined && LANDMARKS.has(v)) ??
  (t.shop !== undefined && t.shop !== "vacant" ? "shop" : undefined) ??
  areaKind(t) ??
  t.amenity ??
  t.building ??
  "named"

/**
 * The map's points of interest: each node by the first of `POI_KEYS` its tags carry, but a peak is a
 * peak whatever else it carries (Monte Marmagna's summit cross, Il Poggio's viewpoint: issue #25),
 * then each named closed way at its centroid, as `area:` and what it is (`wayKind`).
 */
export const extractPois = (osm: Osm): Array<Poi> => {
  const pois: Array<Poi> = []
  for (const n of osm.nodes.values()) {
    const peak = n.tags.natural === "peak"
    const k = peak ? "natural" : POI_KEYS.find((key) => n.tags[key] !== undefined)
    if (
      k === undefined ||
      (!peak &&
        (n.tags.tourism === "information" ||
          n.tags.railway === "level_crossing" ||
          n.tags.amenity === "bench"))
    )
      continue
    if (k === "highway" && n.tags.highway !== "trailhead") continue // crossings, stops, street lamps
    const [x, y] = toLocal(n.lat, n.lon)
    if (inPlay(x, y))
      pois.push({
        id: +n.id,
        kind: `${k}=${n.tags[k]}`,
        ...(n.tags.name ? { name: n.tags.name } : {}),
        x: r1(x),
        y: r1(y),
      })
  }
  // Named polygons (churches, cemetery, station...) as centroid POIs.
  for (const w of osm.ways.values()) {
    if (w.tags.name === undefined || !closed(w) || w.tags.highway !== undefined) continue
    const ring = ringOf(osm, w.nds)
    const x = ring.reduce((s, p) => s + p[0], 0) / ring.length,
      y = ring.reduce((s, p) => s + p[1], 0) / ring.length
    if (inPlay(x, y))
      pois.push({
        id: +w.id,
        kind: `area:${wayKind(w.tags)}`,
        name: w.tags.name,
        x: r1(x),
        y: r1(y),
      })
  }
  return pois
}

/** Whether tags `t` make a bus stop: OSM's `highway=bus_stop`, or a `public_transport=platform` with `bus=yes`. */
const busStopTags = (t: Tags): boolean =>
  t.highway === "bus_stop" || (t.public_transport === "platform" && t.bus === "yes")

/**
 * The map's bus stops (GLOSSARY: Bus stop) in the play area: each node a bus stop's tags mark, then each way they mark (a
 * platform drawn as a line or an area) at the mean of its nodes. A stop drawn both ways, a node and its platform, is two points
 * here: the game snaps each to its lane and merges those that land together (src/sim/bus-stops.ts).
 */
export const extractBusStops = (osm: Osm): Array<BusStop> => {
  const stops: Array<BusStop> = []
  const keep = (x: number, y: number) => {
    if (inPlay(x, y)) stops.push({ x: r1(x), y: r1(y) })
  }
  for (const n of osm.nodes.values())
    if (busStopTags(n.tags)) {
      const [x, y] = toLocal(n.lat, n.lon)
      keep(x, y)
    }
  for (const w of osm.ways.values())
    if (busStopTags(w.tags)) {
      const pts = vertices(osm, closed(w) ? w.nds.slice(0, -1) : w.nds)
      if (pts.length > 0)
        keep(
          pts.reduce((sum, v) => sum + v.x, 0) / pts.length,
          pts.reduce((sum, v) => sum + v.y, 0) / pts.length,
        )
    }
  return stops
}
