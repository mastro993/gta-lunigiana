/**
 * Map vocabulary shared by the build (src/tools) and the runtime map module:
 * where the map lies on the Earth, road classes, building styles, area kinds and the tree-trunk
 * wall size, and the 2 km tile grid the map files are cut on. Imports no data, so the build can use it
 * before the map exists. Game code imports
 * these through `./index.ts`; the sky (`src/sim/sky`) reads the loaded map's place through
 * `place()` (sky/place.ts) instead.
 *
 * @module map/kinds
 */

/** Side of a map tile, m: tile (i, j) is the square x 2000i … 2000(i + 1), y 2000j … 2000(j + 1) on the local origin. */
export const TILE = 2000

/**
 * How far round its square a tile holds the vectors, m: every road, river, barrier, building and
 * area with a segment (a ring's box) within this of the square, whole, so a lookup at a point reads
 * the point's tile alone. More than any carriageway, verge or river bed reaches off its centreline
 * (13 m, a river's bed; the build checks it) and than the minimap's margin round a tile (23.3 m).
 */
export const HALO = 32

/** The most vertices a water piece has (the build checks it): a reach of it is keyed by the piece's index times this, plus its first vertex's. */
export const WATER_VERTICES = 65536

/** A tile's key, `"i_j"`: its file is `<key>.bin`, and "map tile i_j not loaded" names it. */
export const tileKey = (i: number, j: number): string => `${i}_${j}`

/**
 * The tiles [i0, i1] × [j0, j1] whose squares hold the terrain nodes of a map spanning `bounds`
 * (its first and last nodes lie on the bounds): every tile with ground in it. A last node on a seam
 * (Cesena's bounds lie on them) is the shared border of the tile below the seam, not a tile of its own.
 */
export const tileRange = (bounds: {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}): { readonly i0: number; readonly i1: number; readonly j0: number; readonly j1: number } => ({
  i0: Math.floor(bounds.minX / TILE),
  i1: Math.ceil(bounds.maxX / TILE) - 1,
  j0: Math.floor(bounds.minY / TILE),
  j1: Math.ceil(bounds.maxY / TILE) - 1,
})

/**
 * The heightmap node a lookup measures a point's cell from, and its column `i` and row `j`: the
 * region's anchor (src/tools/region.ts), which the map file names (`ax`, `ay`) where it is not the
 * first node (x0, y0). Measured from a node fixed per region, with `i` and `j` added to the whole
 * cells alone, a point's fraction of its cell keeps its bits as parts grow the map.
 */
export const anchorOf = (hm: {
  readonly cell: number
  readonly x0: number
  readonly y0: number
  readonly ax?: number
  readonly ay?: number
}): { readonly x: number; readonly y: number; readonly i: number; readonly j: number } => {
  const x = hm.ax ?? hm.x0,
    y = hm.ay ?? hm.y0
  return { x, y, i: (x - hm.x0) / hm.cell, j: (y - hm.y0) / hm.cell }
}

/**
 * The items 0 … count − 1 in the order of the tiles their points `at` lie in (south to north, then
 * west to east), each tile's in index order. A bake whose items each read the tiles round them runs
 * through them so, as the build keeps only a few tiles decoded (`RESIDENT` in
 * src/tools/bake-worker.ts): in the items' own order it decoded a tile again for almost every item.
 */
export const byTile = (
  count: number,
  at: (k: number) => { readonly x: number; readonly y: number },
): Int32Array => {
  const ti = new Int32Array(count),
    tj = new Int32Array(count)
  for (let k = 0; k < count; k++) {
    const { x, y } = at(k)
    ti[k] = Math.floor(x / TILE)
    tj[k] = Math.floor(y / TILE)
  }
  return Int32Array.from({ length: count }, (_, k) => k).sort(
    (a, b) => tj[a]! - tj[b]! || ti[a]! - ti[b]! || a - b,
  )
}

/** How many rings round a tile `tilesRound` searches before it gives up: farther than any map's tiles reach. */
const RINGS = 64

/**
 * The listed tiles round tile (i, j), which `listed` says is not: those of the nearest ring of
 * tiles round it (along the farther axis) holding any, in key order (south to north, then west to
 * east). A lookup in an unlisted tile (an L's notch) reads them, and the cut keeps each wall or
 * tree whose midpoint falls in it in the one of them nearest that midpoint (the first in key order
 * on a tie). Throws when no ring within `RINGS` holds one.
 */
export const tilesRound = (
  i: number,
  j: number,
  listed: (i: number, j: number) => boolean,
): Array<readonly [number, number]> => {
  for (let ring = 1; ring <= RINGS; ring++) {
    const found: Array<readonly [number, number]> = []
    for (let tj = j - ring; tj <= j + ring; tj++)
      for (let ti = i - ring; ti <= i + ring; ti++)
        if (Math.max(Math.abs(ti - i), Math.abs(tj - j)) === ring && listed(ti, tj))
          found.push([ti, tj])
    if (found.length > 0) return found
  }
  throw new Error(`no listed tile within ${RINGS} rings of tile ${tileKey(i, j)}`)
}

/**
 * Highway classes the build emits, widest first. The build folds each link into the class below
 * (`motorway_link` and `trunk_link` into primary, `primary_link` into secondary, `secondary_link`
 * and `tertiary_link` into tertiary), `living_street` into residential, `footway` and `pedestrian`
 * into path.
 */
export const ROAD_CLASSES = [
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "service",
  "track",
  "path",
  "steps",
] as const
export type RoadClass = (typeof ROAD_CLASSES)[number]

const roadClasses: ReadonlySet<string> = new Set(ROAD_CLASSES)
/** Whether `cls` is one of ROAD_CLASSES. */
export const isRoadClass = (cls: string): cls is RoadClass => roadClasses.has(cls)

/** The road's class; the build only emits `ROAD_CLASSES` (checked by map.map-test.ts), anything else reads as "path". */
export const roadClassOf = (road: { readonly cls: string }): RoadClass =>
  isRoadClass(road.cls) ? road.cls : "path"

/**
 * How far each road class's surface floats above its profile (m); wider classes on top, so junctions
 * never z-fight. Primary, secondary and tertiary roads share one: they are the same asphalt. A step
 * of 0.04 m keeps a class's painted lines (0.02 m over it) under the next class's asphalt where a
 * slip road meets a trunk road or a motorway. The ground model's (`./ground-model.ts`), read by the
 * game and the map build alike (a bridge's deck tops it: `DECK_SLAB`).
 */
export const ROAD_LIFT = {
  motorway: 0.24,
  trunk: 0.2,
  primary: 0.16,
  secondary: 0.16,
  tertiary: 0.16,
  unclassified: 0.14,
  residential: 0.12,
  service: 0.1,
  track: 0.08,
  steps: 0.07,
  path: 0.06,
} as const satisfies Record<RoadClass, number>

/**
 * A bridge's deck as `src/render/lines.ts` draws it: a slab from the deck's top (a road's surface,
 * its profile plus `ROAD_LIFT`, or a rail deck's ballast, `DECK_BALLAST`) `depth` m down, reaching
 * `margin` m past the carriageway or the ballast on either side. The map build keeps the terrain out
 * of it (`src/tools/deck-ground.ts`).
 */
export const DECK_SLAB = { depth: 0.9, margin: 0.4 } as const

/** On a rail bridge the ballast is a flat strip over the deck, m: its width, and its top over the bed's profile. */
export const DECK_BALLAST = { width: 3.2, lift: 0.04 } as const

/**
 * A bridge deck or tunnel within this height (m) of where an actor was holds it: it stands on that
 * one, or where several are (a fork, two spans' joint) on their blend (`groundZ` in
 * `./ground-model.ts`). The map build reads it too: the walls under the decks stand farther than
 * ONE_LEVEL and this under a deck's top (src/tools/deck-walls.ts).
 */
export const ON_DECK = 0.5

/**
 * The clear height of an underpass or a road tunnel whose way has no `maxheight` tag, m: what the
 * map build keeps under a bridge (src/tools/road-levels.ts) and a tunnel's bore is drawn to
 * (src/render/bores.ts).
 */
export const UNDERPASS = 4

/**
 * Two grounds this near in height (m) are one level: bodies meet, a body meets a train's car, and a
 * wall with a level (a bridge's parapet) stops a body, only on one level (`onOneLevel` in
 * src/sim/one-level.ts); a parapet opens only where a road this near its deck reaches it
 * (src/tools/parapets.ts).
 */
export const ONE_LEVEL = 2

/**
 * Per class: carriageway width (m), whether it is asphalt when OSM names no surface, and who uses
 * it (AI traffic and the player's car, the player's car only, or only people on foot). The widths
 * of the classes the Lucido valley lacks (motorway to secondary) are defaults per carriageway for
 * the first part that maps one to measure on the orthophoto (issue #8); a `lanes` tag overrides
 * them (`laneWidth`), and the CTR's road surfaces override both.
 */
export const ROADS = {
  motorway: { w: 11, paved: true, use: "traffic" },
  trunk: { w: 8.5, paved: true, use: "traffic" },
  primary: { w: 7, paved: true, use: "traffic" },
  secondary: { w: 6.5, paved: true, use: "traffic" },
  tertiary: { w: 6.5, paved: true, use: "traffic" },
  unclassified: { w: 5, paved: true, use: "traffic" },
  residential: { w: 4.5, paved: true, use: "traffic" },
  service: { w: 3.5, paved: false, use: "traffic" },
  track: { w: 3, paved: false, use: "drive" },
  path: { w: 1.5, paved: false, use: "walk" },
  steps: { w: 2, paved: false, use: "walk" },
} as const satisfies Record<
  RoadClass,
  { readonly w: number; readonly paved: boolean; readonly use: "traffic" | "drive" | "walk" }
>

/** Whether the player can drive a road of this class (tracks included). */
export const isDrivable = (cls: string): boolean => isRoadClass(cls) && ROADS[cls].use !== "walk"

/** Whether AI traffic may use a road of this class (drivable minus tracks). */
export const isTraffic = (cls: string): boolean => isRoadClass(cls) && ROADS[cls].use === "traffic"

/** Whether a path's `name` names it: it holds a word, where a CAI path's trail number given as its name ("291", "37B") does not. */
export const holdsWord = (name: string | undefined): boolean => /\p{L}{2}/u.test(name ?? "")

/**
 * Whether a road is a motorway or a trunk road (an Italian "strada extraurbana principale"), or one of their slip roads
 * (`ramp`, primary by class): the Codice della Strada keeps people on foot and mopeds such as the Ape 50 off them (art. 175)
 * and bans stopping on their carriageways and ramps (art. 176, comma 5).
 */
export const isMotorRoad = (road: { readonly cls: string; readonly ramp?: boolean }): boolean =>
  road.cls === "motorway" || road.cls === "trunk" || road.ramp === true

/**
 * How far from a road's centreline people walk, m, on either side: its verge, 0.8 m past the
 * carriageway's edge, or 0.3 m off the middle of paths, steps and tracks. A road's own `verge`
 * (the build's, where the verge would run beside the railway) overrides it.
 */
export const vergeOf = (cls: string, w: number): number =>
  cls === "path" || cls === "steps" || cls === "track" ? 0.3 : w / 2 + 0.8

/** How far past its carriageway a road's surface reaches, m: where a wheel stands on it (`groundZ` in `./ground-model.ts`), but in a road tunnel's bore (BORE_PAD). */
export const ROAD_PAD = 0.3

/** Whether `road` has a bore: in a tunnel, and not a building passage, whose house stands over its road. */
export const isBored = (road: { readonly tunnel?: boolean; readonly passage?: boolean }): boolean =>
  road.tunnel === true && road.passage !== true

/**
 * How far past its carriageway's edge a road tunnel's bore reaches, m: its kerbs, out to its walls,
 * which the renderer draws there (`boreOf` in src/render/bores.ts) and the cars meet there
 * (src/tools/bore-walls.ts).
 */
export const BORE_KERB = 1

/**
 * How far past its walls a road tunnel's floor reaches, m: where a wheel or a body's corner stands on
 * it (`groundZ` in `./ground-model.ts`). A body meets a wall with the circles along its axis, so its
 * box's corners reach up to (√2 − 1) of its half width past the wall, 0.53 m the bus's, and its roof's
 * further as it rolls: 0.76 m at 6° on the bus, its roof 2.21 m over its centre of mass. Out to
 * ROAD_PAD alone, a car with its side in the kerbs stood on the hill over the tunnel (issue #265).
 */
export const BORE_PAD = 0.8

/**
 * A tunnel's mouth faces out along its line over this chord, m: its portal (src/render/mouths), and
 * one of the two lines across it past which a road tunnel's floor stops (`pastMouth` in
 * ./ground-buckets.ts).
 */
export const MOUTH_CHORD = 5

/**
 * The vertex of a tunnel's line `pts` (`n` vertices) its mouth at its end `end` (0 or n − 1) faces
 * out from: the first MOUTH_CHORD m or more off it in a straight line, else its other end.
 */
export const chordIn = (pts: ArrayLike<number>, n: number, end: number): number => {
  const x = pts[2 * end]!,
    y = pts[2 * end + 1]!,
    step = end === 0 ? 1 : -1
  let k = end + step
  for (; k > 0 && k < n - 1; k += step) {
    const dx = pts[2 * k]! - x,
      dy = pts[2 * k + 1]! - y
    if (Math.sqrt(dx * dx + dy * dy) >= MOUTH_CHORD) break
  }
  return k
}

/**
 * How far either side of a bridge's or tunnel's centreline someone on foot is on it, m: half a metre
 * past its walkers' verge (`vergeOf`, or the road's own `verge`), and at least ROAD_PAD past its
 * carriageway (`groundZ` in `./ground-model.ts`; the walls under the decks stand there, src/tools/deck-walls.ts).
 */
export const footReach = (cls: string, w: number, verge?: number): number =>
  Math.max(w / 2 + ROAD_PAD, (verge ?? vergeOf(cls, w)) + 0.5)

/**
 * What encloses a garden, a field or a yard, and how high each stands over the ground, m, where no
 * source says: design values the user chose (issue #166), low enough to see over a wall.
 */
export const ENCLOSURE_HEIGHTS = { wall: 1.2, fence: 1.4, hedge: 1.7 } as const
/** A garden wall, a fence or a hedge: the barriers of these kinds are enclosures. */
export type EnclosureKind = keyof typeof ENCLOSURE_HEIGHTS
/** Whether a barrier of `kind` is an enclosure. */
export const isEnclosure = (kind: string): kind is EnclosureKind =>
  Object.hasOwn(ENCLOSURE_HEIGHTS, kind)
/** A wall this high or higher hides who stands behind it, m, as a hedge does; people see over a lower one. */
export const HIDES_FROM = 1.6

/** A traffic lane's width, m: a `lanes` tag on a main road (motorway to secondary) gives it this much per lane. */
export const LANE = 3.5

/** The hard shoulder right of a motorway carriageway's lanes, m. */
export const SHOULDER = 3

/** The classes whose `lanes` tag sets their width (`laneWidth`): the main roads, motorway to secondary. */
const LANED: ReadonlySet<string> = new Set(["motorway", "trunk", "primary", "secondary"])

/** A main road's carriageway width from its OSM `lanes` tag, m (lanes × LANE, plus SHOULDER on a motorway); undefined for other classes. */
export const laneWidth = (cls: string, lanes: number): number | undefined =>
  LANED.has(cls) ? lanes * LANE + (cls === "motorway" ? SHOULDER : 0) : undefined

/**
 * A carriageway's hard shoulder, m: a motorway's SHOULDER, narrowed to what its rightmost lane
 * leaves when that lane's middle would fall left of the centreline (a one-lane carriageway, 6.5 m,
 * keeps 1.5 m: a full shoulder put its lane 1.5 m left, and the lane offset, clamped at the
 * centreline, ran traffic over the shoulder's line); none on other classes.
 */
export const shoulderOf = (road: { readonly cls: string; readonly w: number }): number =>
  road.cls === "motorway" ? Math.max(0, Math.min(SHOULDER, road.w / 2 - LANE / 2)) : 0

/**
 * The nominal traffic lane offset, m right of a road's centreline (drive on the right). A two-way
 * road: a quarter of the width plus 0.2 m on roads 5 m wide or more, 0.5 m on narrower ones. A
 * oneway road: the middle of its rightmost lane (LANE wide, left of a motorway's shoulder,
 * `shoulderOf`), or the centreline where the road is narrower than a lane, since w/4 + 0.2 put a
 * car on a motorway's hard shoulder.
 */
export const laneOffset = (road: {
  readonly cls: string
  readonly w: number
  readonly oneway?: boolean
}): number =>
  road.oneway === true
    ? Math.max(0, road.w / 2 - shoulderOf(road) - LANE / 2)
    : road.w >= 5
      ? road.w / 4 + 0.2
      : 0.5

/**
 * Land-use kinds the build emits: land covers (the woods among them, `WOODS`, and the olive groves,
 * `olive`), a river's gravel (`pebble`) and its water (`river`, `lake`), the sea (`sea`, at 0 m), a
 * beach's sand (`sand`) and a ski piste's cut (`piste`, grass with no trees).
 */
export const AREA_KINDS = [
  "forest",
  "cemetery",
  "pitch",
  "park",
  "parking",
  "vineyard",
  "farmland",
  "farmyard",
  "industrial",
  "residential",
  "platform",
  "school",
  "ruins",
  "grassland",
  "paved",
  "quarry",
  "rock",
  "sparse",
  "scree",
  "scrub",
  "pebble",
  "river",
  "lake",
  "conifer",
  "mixed",
  "olive",
  "sea",
  "sand",
  "piste",
] as const
export type AreaKind = (typeof AREA_KINDS)[number]

const areaKinds: ReadonlySet<string> = new Set(AREA_KINDS)
/** Whether `kind` is one of AREA_KINDS. */
export const isAreaKind = (kind: string): kind is AreaKind => areaKinds.has(kind)

/**
 * The aerialway kinds the map draws (OSM `aerialway=*` on a way), by how: a `ropeway` is a chair
 * lift, gondola or cable car (a cable loop on pylons high over the ground), a `tow` a surface lift
 * (a haul rope on low poles: drag lift, T-bar, J-bar, platter, rope tow), and a `carpet` a magic
 * carpet, a conveyor belt on the ground with no cable or pylon. Any other value (a zip line, a goods
 * lift, an untyped `yes`) is not drawn.
 */
export const LIFT_SHAPES = {
  chair_lift: "ropeway",
  gondola: "ropeway",
  cable_car: "ropeway",
  mixed_lift: "ropeway",
  drag_lift: "tow",
  "t-bar": "tow",
  "j-bar": "tow",
  platter: "tow",
  rope_tow: "tow",
  magic_carpet: "carpet",
} as const
/** An aerialway kind the map draws. */
export type LiftKind = keyof typeof LIFT_SHAPES

const liftKinds: ReadonlySet<string> = new Set(Object.keys(LIFT_SHAPES))
/** Whether `kind` is one of `LIFT_SHAPES`. */
export const isLiftKind = (kind: string): kind is LiftKind => liftKinds.has(kind)

/** The woods, where the trees grow: broadleaf (`forest`, OSM's and the UCS's), and the UCS's conifer and mixed woods. */
export const WOODS = ["forest", "conifer", "mixed"] as const satisfies ReadonlyArray<AreaKind>
/** A kind of wood. */
type Wood = (typeof WOODS)[number]

const woods: ReadonlySet<string> = new Set(WOODS)
/** Whether an area or a cover of `kind` is a wood (`WOODS`). */
export const isWood = (kind: string): kind is Wood => woods.has(kind)

/** Whether an area of `kind` holds water: a river's polygon (its bed, as wide as it spreads), a lake or the sea; a river's gravel (`pebble`) and a beach's sand do not. */
export const isWaterArea = (kind: string): kind is "river" | "lake" | "sea" =>
  kind === "river" || kind === "lake" || kind === "sea"

/**
 * The ground (m a.s.l.) under which a coast's plain lies (the Luni plain's 0-5 m, issue #21): a
 * `waterway=canal` on it is a plain canal (`waterSize`, 4 m), and the beds of the water on it fall
 * to the sea (`bedOf`).
 */
export const PLAIN = 5

/** Half the rail bed's width, m (the map build profiles the track 4 m wide): water this near its centreline would stand on it. */
export const TRACK = 2

/** How far across its centreline `water` holds water, m: out to its gravel bed's half-width (`Water.bed`), or its own where wider. */
export const reachOf = (water: { readonly bed: number; readonly w: number }): number =>
  Math.max(water.bed, water.w / 2)

/**
 * A river polygon's water is its waterways' where they run in it, each part of a reach or a 2 m
 * sample segment inside it this long at least, m: a stream ending on its outline (OSM's riverbank
 * node) runs in none of it, though rounding left 0.1 m of it inside, which held the Magra's polygon
 * on the plain by (−15600, −5800) at a dead end's 3.2 m for 150 m round it, 1.9 m over the river.
 */
export const IN_POLYGON = 1

/**
 * Track on no line, drawn and driven by no train: a loop rejoins other track at both ends
 * (Gragnola's track 1), a siding leads to a dead end (yard tracks, stubs).
 */
export const RAIL_KINDS = ["loop", "siding"] as const
/** A kind of track on no line. */
export type RailKind = (typeof RAIL_KINDS)[number]

/** The rail head over a rail piece's `z` (the bed its sleepers lie on), m: where trains run (`src/sim/rail/lines.ts`) and the rails are drawn (`src/render/rail.ts`). */
export const RAIL_LIFT = 0.12

/**
 * How near its track a platform's edge comes, m: the map's stand 1.63–1.73 m off their tracks'
 * centrelines, and its edges within this of a running track or loop take the yellow line
 * (`src/render/platforms.ts`). A piece no edge of which comes this near any track is no platform
 * people wait on but a walkway (`src/tools/platforms.ts`): a train's step reaches no further.
 */
export const PLATFORM_EDGE = 2.2

/**
 * The first olive tree's id: the olive groves' trees stand on a lattice of their own
 * (src/tools/trees.ts), numbered past every lattice tree's and treetop's (2^28 + 2^30), so a tree is an
 * olive by its id alone (`siteAt` in src/render/tree-species.ts).
 */
export const OLIVE_TREES = 1_342_177_280

/** The conifers' share of a mixed wood: of its trees (src/render/tree-species.ts), and of its crowns that keep their needles through the winter (src/audio/places.ts). */
export const MIXED = 0.45

/** A tree's crown radius, m: the build never makes one narrower than `least` nor wider than `most`. */
export const CROWN_RADII = { least: 1.5, most: 8 } as const

/**
 * The tallest tree the build makes, m. The canopy reads higher only where its surface model errs (on
 * Lunigiana's steep wooded slopes, up to 127 m), and the renderer looks this far over the ground for
 * what stands on it (`HEADROOM` in src/render/chunks.ts, `NEAR` in src/render/sightline.ts).
 */
export const TALLEST_TREE = 50

/** A size's crown in its low 7 bits, dm: up to 12.7 m, past `CROWN_RADII.most`. */
const CROWN_BITS = 128

/**
 * A tree's size, as a tile's third value of each tree holds it: its height over the ground and its
 * crown's radius, m, each to the decimetre, packed as height × 128 + crown (dm).
 */
export const treeSize = (size: { readonly height: number; readonly crown: number }): number => {
  const height = Math.round(size.height * 10),
    crown = Math.round(size.crown * 10)
  if (height < 0 || crown < 0 || crown >= CROWN_BITS)
    throw new Error(`a tree ${size.height} m tall with a crown of ${size.crown} m does not pack`)
  return height * CROWN_BITS + crown
}

/** The height over the ground of a tree of size `size` (`treeSize`), m. */
export const heightOf = (size: number): number => Math.floor(size / CROWN_BITS) / 10

/** The crown's radius of a tree of size `size` (`treeSize`), m. */
export const crownOf = (size: number): number => (size % CROWN_BITS) / 10

/** Side of the square wall around every tree trunk, m. */
export const TRUNK = 0.5

/** Appends the four edges (ax, ay, bx, by) of the TRUNK square centred on (x, y) to `out`. */
export const pushTrunk = (out: Array<number>, x: number, y: number): void => {
  const h = TRUNK / 2
  out.push(
    x - h,
    y - h,
    x + h,
    y - h,
    x + h,
    y - h,
    x + h,
    y + h,
    x + h,
    y + h,
    x - h,
    y + h,
    x - h,
    y + h,
    x - h,
    y - h,
  )
}
