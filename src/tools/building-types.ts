// The classifier: each building's type, sign, height, shared walls, front and annex link, from its
// evidence first (building-evidence.ts) and inferred from its form and its place where the evidence
// is generic (docs/map/building-types.md), its floors the census's (census.ts) where no source
// measures it. It runs once the walls' heights over the finished ground are known (`assembleMap`), on
// whole buildings: the pieces a road cuts a footprint into share an id and are read as one. A
// threshold is one line of the tables below, tuned on orthophotos at the baseline spots of
// docs/specs/building-types.md.
import { orientedBox } from "../render/buildings/footprints.ts"
import { segDist2, staticGrid } from "../sim/collide.ts"
import { type BuildingType, isHome, type Sign } from "../sim/map/building-types.ts"
import { inStoneCore, oldBuildings } from "./building-age.ts"
import { type Claim, type Evidence, settled } from "./building-evidence.ts"
import type { Places } from "./building-place.ts"
import { type Front, frontsOn, type Shared, sharedWalls } from "./building-walls.ts"
import { floorsOf, mostlyOld, TOP_FLOORS } from "./census.ts"
import type { BuildingF, RoadF } from "./features.ts"
import { centroid, grownBox, hash01, pointInRing, ringBox } from "./geometry.ts"

/** A home's storey, m. */
const STOREY = 3
/** What a home's walls rise over its storeys, m: they are measured from the lowest ground round it, and a raised ground floor and the slope add to them (Aulla's two-storey villette stand 7.4 to 8.2 m to the eaves). */
const RAISED = 1
/** The height of a type's walls where no source gives one, m: its typical storeys. */
const TYPICAL = {
  borgo: 6,
  "tower-house": 12,
  palazzo: 9,
  villa: 6,
  villetta: 6,
  "row-house": 6,
  palazzina: 9,
  condominio: 15,
  "town-hall": 9,
  school: 7,
  hospital: 12,
  police: 6,
  civic: 6,
  station: 6,
  church: 10,
  chapel: 5,
  "bell-tower": 15,
  tower: 12,
  castle: 10,
  commercial: 6,
  "beach-club": 3,
  farmhouse: 6,
  barn: 5,
  metato: 4,
  industrial: 6,
  silo: 8,
  substation: 4,
  greenhouse: 3,
  shed: 2.5,
  garage: 2.6,
  ruin: 2.5,
  construction: 6,
} as const satisfies Record<BuildingType, number>

/** A house's form and place, as the inference reads them; a place is looked up only when a rule asks. */
export interface Site {
  /** The ground its units cover together, m². */
  readonly area: number
  /** The ground of its units that hold shops, m². */
  readonly shops: number
  /** Its storeys, by its walls' height, OSM's levels, or where neither is known the census's, or its footprint and place. */
  readonly storeys: number
  /** Whether its footprint is near-square. */
  readonly square: boolean
  readonly old: boolean
  /** Whether it shares a wall with another house, or OSM calls it a terrace. */
  readonly terraced: boolean
  /** Whether no building but its annexes stands within GROUNDS. */
  readonly grounds: boolean
  /** Whether it stands in a stone core. */
  readonly core: boolean
  /** Whether it stands on open land, REMOTE from every settlement OSM names and with no more than SCATTERED homes round it. */
  readonly country: boolean
  readonly beach: boolean
  /** Whether it stands in a broadleaf wood, FAR_FROM_ROAD of any road. */
  readonly wood: boolean
}

/** A villa's grounds, m clear of any other building. */
const GROUNDS = 15
/** How far out of every settlement's disc a farmhouse stands, m. */
const REMOTE = 150
/** The most homes round a farmhouse, and how far round, m: more are a hamlet or a suburb OSM names no place for. */
const SCATTERED = { homes: 10, within: 100 }
/** How far a beach club's front stands from the sand at most, m. */
const SEAFRONT = 40
/** How far from a road a metato stands, m. */
const FAR_FROM_ROAD = 30
/** The longest a near-square footprint is for its width. */
const SQUARE = 1.5

/** The rules of an inferred home, the first that holds. */
const HOMES: ReadonlyArray<readonly [BuildingType, (s: Site) => boolean]> = [
  ["farmhouse", (s) => s.country],
  ["beach-club", (s) => s.storeys === 1 && s.beach],
  ["tower-house", (s) => s.old && s.storeys >= 4 && s.area <= 80 && s.square],
  [
    "villa",
    (s) => s.old && s.area >= 250 && (s.storeys === 2 || s.storeys === 3) && !s.core && s.grounds,
  ],
  ["palazzo", (s) => s.old && s.storeys >= 3 && s.area >= 250],
  ["borgo", (s) => s.old],
  ["villa", (s) => s.area >= 250 && s.storeys <= 2 && s.grounds],
  ["condominio", (s) => s.storeys >= 5 || (s.storeys >= 3 && s.area > 400)],
  ["palazzina", (s) => s.storeys >= 3],
  ["row-house", (s) => s.terraced && s.storeys === 2 && s.area < 150],
  ["villetta", () => true],
]

/** The smallest church, m²: a smaller one is a chapel. */
const CHAPEL = 60
/** The ground a metato covers, m². */
const METATO = { min: 10, max: 60 }
/** The least ground the shops of a commercial building cover, m²; a house with less is a home over its shop front. */
const SHOPS = 600

/** Whether a claim leaves a home's type to its form and place: a home of any kind, or homes over shops. */
const isInferred = (claim: Claim): claim is "home" | "house" | "terrace" | "mixed" | "shops" =>
  claim === "home" ||
  claim === "house" ||
  claim === "terrace" ||
  claim === "mixed" ||
  claim === "shops"
/** Whether a claim is a home's: one the form and place settle, or a home a source names. */
const isDwelling = (claim: Claim): boolean =>
  isInferred(claim) || (claim !== "worship" && claim !== "minor" && isHome(claim))

/** Whether shops over `shops` m² of a building claimed to be `claim` make it a commercial one. */
const isCommercial = (claim: Claim, shops: number): boolean => claim === "shops" && shops >= SHOPS

/** The type of a building the sources claim to be `claim`, of form and place `site`. */
export const typeOf = (claim: Claim, site: Site): BuildingType => {
  if (claim === "worship") return site.area < CHAPEL ? "chapel" : "church"
  if (claim === "minor")
    return site.area >= METATO.min && site.area <= METATO.max && site.wood ? "metato" : "shed"
  if (isCommercial(claim, site.shops)) return "commercial"
  return isInferred(claim) ? HOMES.find(([, holds]) => holds(site))![0] : claim
}

/** The storeys of a home of no known height where no census section says, by its claim, footprint and place: one on the sand, three where it covers a block of flats' ground, else two. */
const guessed = (claim: Claim, area: number, onBeach: () => boolean): number =>
  onBeach() ? 1 : area > 400 && claim !== "house" && claim !== "terrace" ? 3 : 2

/** The walls' height of a building of `type` that no source measures, m: its census `floors`', four standing for more, else its type's. */
const heightOf = (type: BuildingType, floors: number | undefined): number =>
  floors === undefined
    ? TYPICAL[type]
    : floors < TOP_FLOORS
      ? floors * STOREY
      : Math.max(TOP_FLOORS * STOREY, TYPICAL[type])

/** The homes that hold shops on their ground floor in a town. */
const SHOP_HOUSES: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "borgo",
  "palazzo",
  "palazzina",
  "condominio",
])
/** The roads whose fronts hold shops, whether named or not. */
const HIGH_STREETS: ReadonlySet<string> = new Set(["primary", "secondary", "tertiary"])
/** Share of a town's homes on such a street with a shop front. */
const SHOPFRONTS = 0.3

/** What the classifier says of a footprint piece, as the map file holds it (`Building` in src/sim/map/index.ts). */
export interface Classified {
  readonly type: BuildingType
  readonly sign?: Sign
  readonly disused?: true
  readonly shared?: ReadonlyArray<number>
  readonly front?: number
  readonly annexOf?: number
  /** Its walls' height over its floor, m. */
  readonly h: number
}

/** A building's piece as the classifier reads it: its features and its walls' surveyed or tagged height over its floor, m, where one is known. */
export type Piece = Pick<BuildingF, "id" | "evidence" | "levels" | "outer" | "holes"> & {
  readonly height?: number
}

/** A building: its pieces by index, the largest first, and what they come to together. */
interface Unit {
  readonly id: number
  readonly pieces: ReadonlyArray<number>
  readonly evidence: Evidence
  readonly area: number
  readonly height: number | undefined
  readonly old: boolean
}

/** Shoelace area of a flat ring, m². */
const ringArea = (ring: ReadonlyArray<number>): number => {
  let twice = 0
  for (let i = 0, n = ring.length, j = n - 2; i < n; j = i, i += 2)
    twice += ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!
  return Math.abs(twice) / 2
}
const areaOf = (p: Piece): number =>
  ringArea(p.outer) - (p.holes ?? []).reduce((sum, hole) => sum + ringArea(hole), 0)

/** `pieces` by building, in the order of each one's first piece. */
const unitsOf = (pieces: ReadonlyArray<Piece>, places: Places): Array<Unit> => {
  const byId = new Map<number, Array<number>>()
  pieces.forEach((p, i) => {
    const held = byId.get(p.id)
    if (held === undefined) byId.set(p.id, [i])
    else held.push(i)
  })
  const old = oldBuildings(pieces, (x, y) => mostlyOld(places.section(x, y)))
  return [...byId].map(([id, held]) => {
    const areas = new Map(held.map((i) => [i, areaOf(pieces[i]!)]))
    held.sort((a, b) => areas.get(b)! - areas.get(a)! || a - b)
    const { evidence, levels } = pieces[held[0]!]!,
      heights = held.flatMap((i) => pieces[i]!.height ?? [])
    return {
      id,
      pieces: held,
      evidence,
      area: [...areas.values()].reduce((sum, a) => sum + a, 0),
      height:
        heights.length > 0
          ? Math.max(...heights)
          : levels === undefined
            ? undefined
            : levels * STOREY,
      old: old[held[0]!]!,
    }
  })
}

/** An annex covers at most this share of the ground of the house it belongs to: units nearer in size are houses side by side. */
const ANNEX = 0.6
/** An annex stands at least this much lower than its house, m. */
const LOWER = 0.5
/** An annex shares at least this much wall with its house, m. */
const JOINED = 1

/** The claims of one building family: every home is one. */
const kinOf = (claim: Claim): string => (isDwelling(claim) ? "home" : claim)

/**
 * The main unit of each annex, by id: for a unit lower than one of its family it shares a wall with
 * and at most ANNEX of its size, the largest such unit, or the house that one is itself an annex of.
 * Units a survey gives a building record are annexes within it alone. A record is no house by itself:
 * the DBT's holds a whole block of Pontremoli's old town, 33 houses 6 to 24 m tall.
 */
const mainUnits = (
  units: ReadonlyArray<Unit>,
  touching: (u: Unit) => ReadonlyMap<number, number>,
): ReadonlyMap<number, number> => {
  const byId = new Map(units.map((u) => [u.id, u])),
    main = new Map<number, number>()
  for (const u of units) {
    const { record, claims } = u.evidence,
      kin = kinOf(settled(claims))
    let house: Unit | undefined
    for (const [id, length] of touching(u)) {
      const other = byId.get(id)!
      if (
        length >= JOINED &&
        other.evidence.record === record &&
        kinOf(settled(other.evidence.claims)) === kin &&
        u.area <= ANNEX * other.area &&
        u.height !== undefined &&
        other.height !== undefined &&
        u.height <= other.height - LOWER &&
        other.area > (house?.area ?? 0)
      )
        house = other
    }
    if (house !== undefined) main.set(u.id, house.id)
  }
  // An annex's annex is its house's: each link leads to a larger unit, so every chain ends.
  for (const id of main.keys()) {
    let house = main.get(id)!
    for (let next = main.get(house); next !== undefined; next = main.get(house)) house = next
    main.set(id, house)
  }
  return main
}

/** Whether a building of `pieces` whose id is not in `own` comes within GROUNDS of one of the outlines `rings`. */
const neighboursOf = (pieces: ReadonlyArray<Piece>) => {
  const grid = staticGrid(pieces.length, (k) => ringBox(pieces[k]!.outer), 32)
  const apart = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean => {
    for (let i = 0; i < a.length; i += 2)
      for (let j = 0, m = b.length; j < m; j += 2) {
        const d2 = segDist2(a[i]!, a[i + 1]!, b[j]!, b[j + 1]!, b[(j + 2) % m]!, b[(j + 3) % m]!).d2
        if (d2 < GROUNDS * GROUNDS) return false
      }
    return !pointInRing(a[0]!, a[1]!, b)
  }
  return (own: ReadonlySet<number>, rings: ReadonlyArray<ReadonlyArray<number>>): boolean =>
    rings.some((ring) => {
      let near = false
      grid(...grownBox(ringBox(ring), GROUNDS), (k) => {
        const other = pieces[k]!
        near ||= !own.has(other.id) && !(apart(ring, other.outer) && apart(other.outer, ring))
      })
      return near
    })
}

/** The longest edge of the ring `outer` not in `shared`, where the renderer puts the door of a building with no front; 0 where every edge is shared. */
const longestOf = (outer: ReadonlyArray<number>, shared: ReadonlyArray<number>): number => {
  let best = 0,
    longest = 0
  for (let k = 0; k < outer.length / 2; k++) {
    const j = (2 * k + 2) % outer.length,
      len = Math.hypot(outer[j]! - outer[2 * k]!, outer[j + 1]! - outer[2 * k + 1]!)
    if (len > longest && !shared.includes(k)) [best, longest] = [k, len]
  }
  return best
}

/** Each of `pieces`' type and what goes with it, in their order: see the module header. */
export const classify = (
  pieces: ReadonlyArray<Piece>,
  roads: ReadonlyArray<RoadF>,
  places: Places,
): Array<Classified> => {
  const units = unitsOf(pieces, places),
    shared: ReadonlyArray<Shared> = sharedWalls(pieces),
    frontOf = frontsOn(roads),
    crowded = neighboursOf(pieces)
  const touching = (u: Unit): ReadonlyMap<number, number> => {
    if (u.pieces.length === 1) return shared[u.pieces[0]!]!.with
    const all = new Map<number, number>()
    for (const i of u.pieces)
      for (const [id, length] of shared[i]!.with) all.set(id, (all.get(id) ?? 0) + length)
    return all
  }
  const main = mainUnits(units, touching),
    houses = new Map<number, Array<Unit>>()
  for (const u of units) if (!main.has(u.id)) houses.set(u.id, [u])
  for (const u of units) if (main.has(u.id)) houses.get(main.get(u.id)!)!.push(u)

  const homes = [...houses.values()].flatMap(([u]) =>
      isDwelling(settled(u!.evidence.claims)) ? [centroid(pieces[u!.pieces[0]!]!.outer)] : [],
    ),
    homesIn = staticGrid(homes.length, (k) => [...homes[k]!, ...homes[k]!], SCATTERED.within)
  const dwellings = new Set(
    units.flatMap((u) => (isDwelling(settled(u.evidence.claims)) ? [u.id] : [])),
  )
  /** Whether no more than SCATTERED homes stand round the one at (x, y). */
  const scattered = (x: number, y: number): boolean => {
    const { within } = SCATTERED
    let others = -1 // itself
    homesIn(x - within, y - within, x + within, y + within, (k) => {
      if (Math.hypot(homes[k]![0] - x, homes[k]![1] - y) <= within) others++
    })
    return others <= SCATTERED.homes
  }

  /** What the units of a house come to together, its main unit first. */
  const formOf = (members: ReadonlyArray<Unit>) => {
    const claims = members.flatMap((u) => u.evidence.claims) as unknown as Evidence["claims"]
    return {
      claims,
      claim: settled(claims),
      area: members.reduce((sum, u) => sum + u.area, 0),
      shops: members.reduce(
        (sum, u) => (settled(u.evidence.claims) === "shops" ? sum + u.area : sum),
        0,
      ),
      at: centroid(pieces[members[0]!.pieces[0]!]!.outer),
    }
  }
  /** The floors the census gives each home that no source measures or names, by its main unit's id. */
  const counted = floorsOf(
    [...houses.values()].flatMap((members) => {
      const { id, height } = members[0]!
      if (height !== undefined) return []
      const { claim, area, shops, at } = formOf(members),
        section = places.section(...at)
      return section === undefined ||
        !isInferred(claim) ||
        isCommercial(claim, shops) ||
        places.onBeach(...at)
        ? []
        : [{ id, area, section }]
    }),
  )

  /** The type of the house of `members`, its main unit first, whose front faces out at (fx, fy). */
  const typeOfHouse = (members: ReadonlyArray<Unit>, fx: number, fy: number): BuildingType => {
    const [house] = members as readonly [Unit, ...ReadonlyArray<Unit>],
      ids = new Set(members.map((u) => u.id)),
      { claims, claim, area, shops, at } = formOf(members),
      [x, y] = at,
      largest = pieces[house.pieces[0]!]!
    return typeOf(claim, {
      area,
      shops,
      storeys:
        house.height === undefined
          ? (counted.get(house.id) ??
            guessed(claims.find((c) => c === "house" || c === "terrace") ?? claim, area, () =>
              places.onBeach(x, y),
            ))
          : Math.max(1, Math.round((house.height - RAISED) / STOREY)),
      old: house.old,
      get square() {
        const box = orientedBox(largest.outer)
        return box.a <= SQUARE * box.b
      },
      get terraced() {
        return (
          claims.includes("terrace") ||
          members.some((u) =>
            [...touching(u).keys()].some((id) => !ids.has(id) && dwellings.has(id)),
          )
        )
      },
      get grounds() {
        return !crowded(
          ids,
          members.flatMap((u) => u.pieces.map((i) => pieces[i]!.outer)),
        )
      },
      get core() {
        return inStoneCore(x, y)
      },
      get country() {
        return places.remote(x, y, REMOTE) && places.open(x, y) && scattered(x, y)
      },
      get beach() {
        // The census's one floor is a low house's by the sand, no beach club's.
        return places.onBeach(x, y) || (!counted.has(house.id) && places.byBeach(fx, fy, SEAFRONT))
      },
      get wood() {
        return places.broadleaf(x, y) && !places.byRoad(x, y, FAR_FROM_ROAD)
      },
    })
  }

  const out: Array<Classified> = []
  for (const members of houses.values()) {
    const fronts = new Map<number, Front>()
    for (const u of members)
      for (const i of u.pieces) {
        const front = frontOf(pieces[i]!.outer, shared[i]!.edges)
        if (front !== undefined) fronts.set(i, front)
      }
    const first = members[0]!.pieces[0]!,
      { outer } = pieces[first]!,
      edge = fronts.get(first)?.edge ?? longestOf(outer, shared[first]!.edges),
      next = (2 * edge + 2) % outer.length
    const type = typeOfHouse(
      members,
      (outer[2 * edge]! + outer[next]!) / 2,
      (outer[2 * edge + 1]! + outer[next + 1]!) / 2,
    )
    members.forEach((u, m) => {
      const { evidence } = u,
        claim = settled(evidence.claims),
        [x, y] = centroid(pieces[u.pieces[0]!]!.outer),
        faced = fronts.get(u.pieces[0]!)
      const shops =
        type !== "commercial" &&
        (claim === "shops" ||
          claim === "mixed" ||
          (m === 0 &&
            SHOP_HOUSES.has(type) &&
            faced?.street !== undefined &&
            (HIGH_STREETS.has(faced.street.cls) || faced.street.name !== undefined) &&
            hash01(u.id, 11) < SHOPFRONTS &&
            places.inTown(x, y)))
      const sign = evidence.sign ?? (shops ? "shopfront" : undefined)
      for (const i of u.pieces) {
        const { edges } = shared[i]!,
          front = fronts.get(i)
        out[i] = {
          type,
          ...(sign === undefined ? {} : { sign }),
          ...(evidence.disused === true ? { disused: true } : {}),
          ...(edges.length === 0 ? {} : { shared: edges }),
          ...(front === undefined ? {} : { front: front.edge }),
          ...(m === 0 ? {} : { annexOf: members[0]!.id }),
          h: pieces[i]!.height ?? u.height ?? heightOf(type, counted.get(members[0]!.id)),
        }
      }
    })
  }
  return out
}
