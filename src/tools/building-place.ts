// What stands round a point, as the classifier (building-types.ts) asks it of a building's place:
// the land cover under it, how far the nearest settlement, drivable road and beach lie, whether it is
// in a town, and what the census counted round it.
import { inRings, segDist2, staticGrid } from "../sim/collide.ts"
import type { Area } from "../sim/map/index.ts"
import { isDrivable } from "../sim/map/kinds.ts"
import { fillRank, OPEN_COVERS } from "../sim/map/raster.ts"
import { type Section, sectionsAt } from "./census.ts"
import type { PlacedDistrict } from "./districts.ts"
import type { RoadF } from "./features.ts"
import { ringBox } from "./geometry.ts"

/** The OSM places whose centres have streets of shops. */
const TOWNS: ReadonlySet<string> = new Set(["town", "city"])

/** A line's segments, flat (ax, ay, bx, by), whether any of which come within a distance of a point. */
const linesNear = (segments: ReadonlyArray<readonly [number, number, number, number]>) => {
  const grid = staticGrid(
    segments.length,
    (k) => {
      const [ax, ay, bx, by] = segments[k]!
      return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
    },
    64,
  )
  return (x: number, y: number, r: number): boolean => {
    let near = false
    grid(x - r, y - r, x + r, y + r, (k) => {
      near ||= segDist2(x, y, ...segments[k]!).d2 <= r * r
    })
    return near
  }
}

/** The closed ring `ring`'s segments. */
const segmentsOf = (
  ring: ReadonlyArray<number>,
): Array<readonly [number, number, number, number]> =>
  Array.from({ length: ring.length / 2 }, (_, k) => {
    const j = (2 * k + 2) % ring.length
    return [ring[2 * k]!, ring[2 * k + 1]!, ring[j]!, ring[j + 1]!] as const
  })

/** The lookups of a building's place, over the build's areas, roads, districts and census sections. */
export const placesOf = ({
  areas,
  roads,
  districts,
  census = [],
}: {
  readonly areas: ReadonlyArray<Area>
  readonly roads: ReadonlyArray<RoadF>
  readonly districts: ReadonlyArray<PlacedDistrict>
  readonly census?: ReadonlyArray<Section>
}) => {
  const areaIn = staticGrid(areas.length, (k) => ringBox(areas[k]!.rings[0]!), 128)
  /** The kind of the area drawn at (x, y), the last over the others in the land cover's order (`fillRank`); undefined where none covers it, a meadow. */
  const areaAt = (x: number, y: number): string | undefined => {
    let top = -1
    areaIn(x, y, x, y, (k) => {
      if (!inRings(areas[k]!.rings, x, y)) return
      const rank = top < 0 ? -1 : fillRank(areas[top]!.kind) - fillRank(areas[k]!.kind)
      if (rank < 0 || (rank === 0 && k > top)) top = k
    })
    return areas[top]?.kind
  }
  const settlements = districts.filter((d) => d.place !== undefined),
    towns = settlements.filter((d) => TOWNS.has(d.place!)),
    sand = areas.filter((a) => a.kind === "sand")
  return {
    /** Whether (x, y) is on open, unpaved land. */
    open: (x: number, y: number): boolean => {
      const kind = areaAt(x, y)
      return kind === undefined || OPEN_COVERS.has(kind)
    },
    /** Whether (x, y) is in a broadleaf wood. */
    broadleaf: (x: number, y: number): boolean => areaAt(x, y) === "forest",
    /** Whether (x, y) is `r` m or more from every settlement's disc. */
    remote: (x: number, y: number, r: number): boolean =>
      settlements.every((d) => Math.hypot(x - d.x, y - d.y) - d.r >= r),
    /** Whether (x, y) is inside a town's disc. */
    inTown: (x: number, y: number): boolean =>
      towns.some((d) => Math.hypot(x - d.x, y - d.y) <= d.r),
    /** Whether a drivable road runs within `r` m of (x, y). */
    byRoad: linesNear(
      roads.flatMap((road) =>
        isDrivable(road.cls)
          ? road.pts.slice(1).map((b, k) => [road.pts[k]!.x, road.pts[k]!.y, b.x, b.y] as const)
          : [],
      ),
    ),
    /** Whether a beach's edge comes within `r` m of (x, y). */
    byBeach: linesNear(sand.flatMap((a) => segmentsOf(a.rings[0]!))),
    /** The census section round (x, y), where the region's sources hold one with homes. */
    section: sectionsAt(census),
    /** Whether (x, y) is on a beach. */
    onBeach: (x: number, y: number): boolean => areaAt(x, y) === "sand",
  }
}

/** A building's place (`placesOf`). */
export type Places = ReturnType<typeof placesOf>
