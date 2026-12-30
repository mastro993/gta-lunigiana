// The buildings, each with what every source says of it (building-evidence.ts): the surveys' where
// they map the ground, OSM's elsewhere, in local metres, clipped to the built terrain's box and kept
// where their centre is in play. `clipBuildings` (house-walls.ts) then cuts them at the roads, and
// `classify` (building-types.ts) reads the evidence once their floors are known.
import { staticGrid } from "../sim/collide.ts"
import { type Sign, SIGNS } from "../sim/map/building-types.ts"
import { type Claim, isNamed, osmClaim, osmSign, poiClaim } from "./building-evidence.ts"
import { cesenaHeight, ROCCA } from "./cesena-sites.ts"
import type { Survey } from "./ctr.ts"
import { type BuildingF, closed, isBuilding, ringOf } from "./features.ts"
import {
  centroid,
  clipRing,
  flatRing,
  grownBox,
  type P,
  pointInRing,
  r1,
  ringBox,
  segDist2,
  TERRAIN_BOX,
  toLocal,
} from "./geometry.ts"
import { assembleRings, type Osm, type Tags } from "./osm.ts"
import { apartFrom } from "./overlap.ts"
import { inPlay } from "./play-area.ts"

/** Farthest a point of interest stands from the building it is in, m: OSM's often lies on its doorstep. */
const DOORSTEP = 10

/**
 * Buildings: the surveys' where they map the ground (`readSurveys`), OSM's elsewhere and its castles
 * and forts everywhere, but where one shares half the smaller one's area with a surveyed building
 * (`apartFrom`), each clipped to the
 * built terrain's box and kept (`held`) where the centre of its clipped outline is in the play area
 * (an outline edge inside the box may cut through a house, which then stands whole or not at all;
 * one across the box's edge stands clipped), the others `beyond` it, for the trees to keep off. A
 * surveyed building inside an OSM footprint takes its name and its evidence, but a named use some
 * surveyed unit in that footprint claims itself (the church): then the other units are the houses
 * around it.
 */
export const extractBuildings = (
  osm: Osm,
  survey: Survey,
  cesena = false,
): { readonly held: Array<BuildingF>; readonly beyond: Array<BuildingF> } => {
  const fromOsm = osmBuildings(osm, cesena)
  const osmIn = staticGrid(fromOsm.length, (k) => ringBox(fromOsm[k]!.outer), 32)
  /** The index of the first OSM footprint (file order) around the point, or -1. */
  const hostOf = (x: number, y: number) => {
    let first = fromOsm.length
    osmIn(x, y, x, y, (k) => {
      if (k < first && pointInRing(x, y, fromOsm[k]!.outer)) first = k
    })
    return first < fromOsm.length ? first : -1
  }
  const hosts = survey.buildings.map((b) => hostOf(...centroid(b.outer)))
  /** The OSM footprints whose named use a surveyed unit inside claims itself. */
  const found = new Set(
    hosts.filter((h, i) => h >= 0 && survey.buildings[i]!.claim === fromOsm[h]!.evidence.claims[0]),
  )
  const surveyed = survey.buildings.map(
    ({ id, claim, sign, disused, record, height, eave, outer, holes }, i): BuildingF => {
      const host = fromOsm[hosts[i]!],
        hostClaim = host?.evidence.claims[0],
        shown = sign ?? host?.evidence.sign
      return {
        id,
        ...(host?.name === undefined ? {} : { name: host.name }),
        evidence: {
          claims:
            hostClaim === undefined || (isNamed(hostClaim) && found.has(hosts[i]!))
              ? [claim]
              : [claim, hostClaim],
          ...(shown === undefined ? {} : { sign: shown }),
          ...(disused === undefined ? {} : { disused }),
          ...(record === undefined ? {} : { record }),
        },
        ...(height === undefined ? {} : { height }),
        ...(host?.levels === undefined ? {} : { levels: host.levels }),
        ...(eave === undefined ? {} : { eave }),
        outer,
        ...(holes === undefined ? {} : { holes }),
      }
    },
  )
  // A castle or fort OSM maps stays where a survey maps the ground: a survey may keep one among its
  // monuments rather than its buildings (the NC5's Fortezza di Sarzanello, issue #20).
  const forts = fortified(osm)
  // The survey's mapped areas by their boxes: every OSM building against every sheet's area made
  // 10 GB of garbage on Lunigiana, and grew with both.
  const { mapped } = survey,
    mappedIn = staticGrid(mapped.length, (k) => ringBox(mapped[k]!), 256)
  const inMapped = ([x, y]: readonly [number, number]): boolean => {
    let hit = false
    mappedIn(x, y, x, y, (k) => (hit ||= pointInRing(x, y, mapped[k]!)))
    return hit
  }
  const unmapped = apartFrom(
    survey.buildings,
    fromOsm.filter((b) => forts.has(b.id) || !inMapped(centroid(b.outer))),
  )
  const all = withInterests(osm, [...unmapped, ...surveyed]),
    held = all.map((b) => inPlay(...centroid(b.outer)))
  return { held: all.filter((_, k) => held[k]), beyond: all.filter((_, k) => !held[k]) }
}

/** The outlines OSM draws round a castle or a fort (`historic=castle|fort`) that are no building themselves: the Fortezza Firmafede's walls hold a dozen surveyed units and an untagged OSM building. */
const castleGrounds = (osm: Osm): Array<ReadonlyArray<P>> => {
  const grounds = (t: Tags) => (t.historic === "castle" || t.historic === "fort") && !isBuilding(t)
  return [
    ...[...osm.ways.values()]
      .filter((w) => grounds(w.tags) && closed(w))
      .map((w) => ringOf(osm, w.nds)),
    ...[...osm.relations.values()]
      .filter((r) => r.tags.type === "multipolygon" && grounds(r.tags))
      .flatMap((r) => assembleRings(osm, r, "outer").map((ring) => ringOf(osm, ring))),
  ]
}

/** `buildings` with the castle whose grounds (`castleGrounds`) each stands in, and with what each of OSM's points of interest says given to the one that holds it, else to the nearest within DOORSTEP: its use after the building's own claims, and of the signs of one building the first of `SIGNS`. */
const withInterests = (osm: Osm, buildings: ReadonlyArray<BuildingF>): Array<BuildingF> => {
  const grid = staticGrid(buildings.length, (k) => ringBox(buildings[k]!.outer), 32)
  const buildingAt = (x: number, y: number): number => {
    let best = -1,
      nearest = DOORSTEP * DOORSTEP
    grid(...grownBox([x, y, x, y], DOORSTEP), (k) => {
      const { outer } = buildings[k]!,
        n = outer.length
      let d2 = pointInRing(x, y, outer) ? 0 : Infinity
      for (let i = 0; d2 > 0 && i < n; i += 2)
        d2 = Math.min(
          d2,
          segDist2(x, y, outer[i]!, outer[i + 1]!, outer[(i + 2) % n]!, outer[(i + 3) % n]!).d2,
        )
      if (d2 < nearest || (d2 === nearest && best < 0)) [best, nearest] = [k, d2]
    })
    return best
  }
  const uses = new Map<number, Array<Claim>>(),
    signs = new Map<number, Sign>()
  for (const ring of castleGrounds(osm)) {
    const outline = ring.flat()
    grid(...ringBox(outline), (k) => {
      if (pointInRing(...centroid(buildings[k]!.outer), outline))
        uses.set(k, [...(uses.get(k) ?? []), "castle"])
    })
  }
  for (const node of osm.nodes.values()) {
    const use = poiClaim(node.tags),
      sign = osmSign(node.tags)
    if (use === undefined && sign === undefined) continue
    const k = buildingAt(...toLocal(node.lat, node.lon))
    if (k < 0) continue
    if (use !== undefined) uses.set(k, [...(uses.get(k) ?? []), use])
    if (sign !== undefined) {
      const shown = signs.get(k) ?? buildings[k]!.evidence.sign
      signs.set(
        k,
        SIGNS.find((s) => s === sign || s === shown)!,
      )
    }
  }
  return buildings.map((b, k) => {
    const use = uses.get(k),
      sign = signs.get(k)
    if (use === undefined && sign === undefined) return b
    return {
      ...b,
      evidence: {
        ...b.evidence,
        claims: [...b.evidence.claims, ...(use ?? [])],
        ...(sign === undefined ? {} : { sign }),
      },
    }
  })
}

/** The ids of OSM's castles and forts (`historic=castle|fort`, `building=castle|fortress`), ways and relations. */
const fortified = (osm: Osm): ReadonlySet<number> => {
  const fort = (t: Tags) =>
    t.historic === "castle" ||
    t.historic === "fort" ||
    t.building === "castle" ||
    t.building === "fortress"
  return new Set(
    [...osm.ways.values(), ...osm.relations.values()].flatMap((e) => (fort(e.tags) ? [+e.id] : [])),
  )
}

/** The number a tag gives, if it gives one over 0: 208 buildings are tagged 0.00 m high. */
const positive = (tag: string | undefined): number | undefined => {
  const n = Number.parseFloat(tag ?? "")
  return n > 0 ? n : undefined
}

const osmBuildings = (osm: Osm, cesena: boolean): Array<BuildingF> => {
  const rels = [...osm.relations.values()].filter(
    (r) => r.tags.type === "multipolygon" && isBuilding(r.tags),
  )
  const inRel = new Set(rels.flatMap((r) => r.members.map((m) => m.ref)))
  const make = (
    id: string,
    t: Tags,
    outer: Array<P>,
    holes: Array<Array<P>>,
    nodes: ReadonlyArray<string>,
  ): BuildingF | undefined => {
    const o = flatRing(clipRing(outer, TERRAIN_BOX), true)
    if (o === undefined) return undefined
    const height = positive(t.height),
      footprintHeight = height === undefined && cesena ? cesenaHeight(id, nodes) : undefined,
      levels = positive(t["building:levels"]),
      sign = osmSign(t)
    const hs = holes
      .map((r) => flatRing(clipRing(r, TERRAIN_BOX), false))
      .filter((r) => r !== undefined)
    return {
      id: +id,
      ...(t.name ? { name: t.name } : {}),
      evidence: { claims: [osmClaim(t)], ...(sign === undefined ? {} : { sign }) },
      ...(height === undefined ? {} : { height: r1(Math.min(Math.max(height, 2.5), 22)) }),
      ...(footprintHeight === undefined ? {} : { footprintHeight: r1(footprintHeight) }),
      ...(levels === undefined ? {} : { levels }),
      outer: o,
      ...(hs.length > 0 ? { holes: hs } : {}),
    }
  }
  return [
    ...[...osm.ways.values()]
      .filter((w) => isBuilding(w.tags) && !inRel.has(w.id) && closed(w))
      .map((w) => make(w.id, w.tags, ringOf(osm, w.nds), [], w.nds)),
    ...rels.flatMap((r) => {
      const inner = assembleRings(osm, r, "inner").map((ring) => ringOf(osm, ring))
      return assembleRings(osm, r, "outer").map((nodes) => {
        const outer = ringOf(osm, nodes)
        // The Rocca maps its separate keeps in the same relation as the curtain walls.
        const holes =
          cesena && r.id === ROCCA
            ? inner.filter((hole) => hole.length > 0 && pointInRing(...hole[0]!, outer.flat()))
            : inner
        return make(r.id, r.tags, outer, holes, nodes)
      })
    }),
  ].filter((b) => b !== undefined)
}
