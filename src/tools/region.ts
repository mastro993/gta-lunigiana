// The maps the build makes and the parts each is made of.
// - Regions: separately built maps (Lunigiana, Cesena), never sharing survey inputs; the build
//   and the geometry read the one `--region` names (REGION, Lunigiana by default). A
//   region's play area is the union of its parts' (play-area.ts); its built terrain is the box round
//   every part's rectangles (`bounds`), its tiles those the rectangles meet, and its trees stand on
//   a lattice from a corner fixed for good (`anchor`, trees.ts).
// - Test regions (issue #7): other shapes and sizes built from Lunigiana's inputs, in its frame and
//   on its anchor, into `test-maps/` (gitignored), to check the build; the game never loads them.
//   None has buildings of its own today (`ownBuildings` went with `pontremoli-town`); a test
//   region may have terrain (`ownTerrain`, issues #10 and #13) or OSM of its own (`ownOsm`, issue
//   #13), as the retired `magra-coast` did, and a part's Regione Liguria sources are its own anyway
//   (`ligDir`, issue #12).
// - Parts (issue #3): the Lunigiana map grows one part at a time, each a key, a title and its
//   rectangles in local metres, on 100 m multiples, and optionally a mask inside them. Today's map
//   is parts `lucido`, `fivizzano`, `fosdinovo`, `aulla`, `sarzana`, `bagnone`, `comano`,
//   `pontremoli`, `coast`, `cisa` and `zeri`. The part tools (`rt-index`, `pick-sheets`,
//   `pick-lidar`, `coverage`, `footprint-check`), `fetch-rt`, `fetch-lig` and `fetch-osm` take parts
//   from here, and each part has an OSM extract of its own (`osmFile`), which the build merges with
//   its region's others'.

// The game loads this module (through geometry.ts), so it imports no Node built-in
// (`src/__tests__/browser.test.ts`).
import type { MapId } from "../maps.ts"
import { tileRange } from "../sim/map/kinds.ts"
import {
  AULLA_MASK,
  BAGNONE_MASK,
  CISA_MASK,
  COAST_MASK,
  COMANO_MASK,
  FIVIZZANO_MASK,
  FOSDINOVO_MASK,
  SARZANA_MASK,
  ZERI_MASK,
} from "./part-masks.ts"

/** A rectangle [minX, minY, maxX, maxY] in local metres. */
export type Rect = readonly [number, number, number, number]

/** A part of a map: its key (the tools' argument), its title, its rectangles and its mask. */
export interface Part {
  readonly key: string
  readonly title: string
  readonly rects: ReadonlyArray<Rect>
  /**
   * The part's play area where it is less than its rectangles: one simple counter-clockwise flat
   * ring [x0, y0, x1, y1, ...] on 0.1 m, inside the rectangles (`checkMask`); Lunigiana's are kept
   * in part-masks.ts. Without one, the part plays over the whole of its rectangles.
   */
  readonly mask?: ReadonlyArray<number>
}

/** A separately built map; survey inputs are never shared between regions, but a test region's. */
export interface Region {
  /** The `--region` argument that selects it. */
  readonly key: string
  /** The map whose inputs and local frame it is built from (its parts' OSM, `osmFiles`, …). */
  readonly id: MapId
  /** Its files' name: the global file `<file>.bin` and the tiles `<file>/<i>_<j>.bin`, in `mapDir`. */
  readonly file: string
  /** A test region: built from another region's inputs to check the build, into `test-maps/`; never shipped, and fetched for only when it has terrain of its own. */
  readonly test: boolean
  /**
   * A test region with terrain of its own (issue #10): `fetch-rt --region <key>` mosaics its part's
   * manifest into `data/raw/rt/<key>` (`dtmDir`), which the build reads instead of Lunigiana's.
   */
  readonly ownTerrain: boolean
  /**
   * A test region with OpenStreetMap of its own (issue #13): `fetch-osm <part>` writes OSM's whole
   * extract over its part into data/raw/osm/<part>.osm.gz (`osmFile`), which the build reads instead
   * of Lunigiana's parts'; with terrain of its own too, the build makes its map from its own inputs.
   */
  readonly ownOsm: boolean
  readonly origin: { readonly lat: number; readonly lon: number }
  /** Its parts: the play area is the union of their masks, or their rectangles where they have none. */
  readonly parts: ReadonlyArray<Part>
  /** The box round every part's rectangles: the built terrain, which the play area lies in. */
  readonly bounds: {
    readonly minX: number
    readonly minY: number
    readonly maxX: number
    readonly maxY: number
  }
  /** The 2 km tiles its parts' rectangles meet, south to north, then west to east: the trees cover these. */
  readonly tiles: ReadonlyArray<{ readonly i: number; readonly j: number }>
  /**
   * The south-west corner of the tree lattice and the pixels it reads, local metres on the 4 m
   * treetop cells (trees.ts): set once, where the first part's corner was, and never moved, so no lattice tree
   * moves and no tree changes its id as parts are added.
   */
  readonly anchor: { readonly x: number; readonly y: number }
}

/** Whether local (x, y) lies in one of the rectangles. */
export const inRects = (rects: ReadonlyArray<Rect>, x: number, y: number): boolean =>
  rects.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)

/** A rectangle as a counter-clockwise flat ring from its south-west corner. */
export const rectRing = ([x0, y0, x1, y1]: Rect): Array<number> => [x0, y0, x1, y0, x1, y1, x0, y1]

/** The local box [minX, minY, maxX, maxY] round every rectangle. */
export const rectsBox = (rects: ReadonlyArray<Rect>): Rect => [
  Math.min(...rects.map((r) => r[0])),
  Math.min(...rects.map((r) => r[1])),
  Math.max(...rects.map((r) => r[2])),
  Math.max(...rects.map((r) => r[3])),
]

/** The sign of the turn a → b → c, exact on integers: 1 left, −1 right, 0 straight. */
const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax))

/** Whether c, on the line through a and b, lies between them (ends included). */
const between = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  Math.min(ax, bx) <= cx &&
  cx <= Math.max(ax, bx) &&
  Math.min(ay, by) <= cy &&
  cy <= Math.max(ay, by)

/** Whether two segments [ax, ay, bx, by] share any point. */
const meet = ([ax, ay, bx, by]: Rect, [cx, cy, dx, dy]: Rect): boolean => {
  const d1 = turn(cx, cy, dx, dy, ax, ay),
    d2 = turn(cx, cy, dx, dy, bx, by),
    d3 = turn(ax, ay, bx, by, cx, cy),
    d4 = turn(ax, ay, bx, by, dx, dy)
  if (d1 * d2 < 0 && d3 * d4 < 0) return true
  return (
    (d1 === 0 && between(cx, cy, dx, dy, ax, ay)) ||
    (d2 === 0 && between(cx, cy, dx, dy, bx, by)) ||
    (d3 === 0 && between(ax, ay, bx, by, cx, cy)) ||
    (d4 === 0 && between(ax, ay, bx, by, dx, dy))
  )
}

/** The narrowest strip of play, or of ground beyond it, a mask may leave between two edges, m. */
const NARROWEST = 2.6

/**
 * Throws, naming the part and the fault, unless its mask (if any) is one simple counter-clockwise
 * ring on 0.1 m lying in its rectangles: at least three vertices, no edge meeting another but at
 * the vertex they share, no strip narrower than `NARROWEST` between two edges, every stretch of
 * every edge in a rectangle, and no ground outside the rectangles inside it (a gap they leave).
 * Checked on whole decimetres, so the predicates are exact (a strip's width to float precision).
 */
export const checkMask = ({ key, rects, mask }: Part): void => {
  if (mask === undefined) return
  const fail = (why: string): never => {
    throw new Error(`part ${key}'s mask ${why}`)
  }
  if (mask.length < 6 || mask.length % 2 !== 0) fail("needs three or more (x, y) vertices")
  if (mask.some((v) => Math.round(v * 10) / 10 !== v)) fail("has a vertex off the 0.1 m lattice")
  const dm = mask.map((v) => Math.round(v * 10)),
    n = dm.length / 2
  const edge = (i: number): Rect => [
    dm[2 * i]!,
    dm[2 * i + 1]!,
    dm[(2 * i + 2) % dm.length]!,
    dm[(2 * i + 3) % dm.length]!,
  ]
  let area = 0
  for (let i = 0; i < n; i++) {
    const [ax, ay, bx, by] = edge(i)
    area += ax * by - bx * ay
  }
  if (area <= 0) fail("is not counter-clockwise")
  for (let i = 0; i < n; i++) {
    const [ax, ay, bx, by] = edge(i)
    if (ax === bx && ay === by) fail(`repeats vertex ${i}`)
  }
  for (let i = 0; i < n; i++) {
    const [ax, ay, bx, by] = edge(i)
    // The next edge may only share its first vertex: it must not fold back along this one.
    const [, , cx, cy] = edge((i + 1) % n)
    if (turn(ax, ay, bx, by, cx, cy) === 0 && !between(ax, ay, cx, cy, bx, by))
      fail(`folds back at vertex ${(i + 1) % n}`)
    for (let j = i + 2; j < n; j++)
      if ((j + 1) % n !== i && meet(edge(i), edge(j))) fail(`crosses itself: edges ${i} and ${j}`)
  }
  // No strip of play, or of the ground beyond it, narrower than the widest vehicle (the bus's
  // 2.55 m, traffic-models.ts) between two edges: the outline walls both its sides, so a needle of
  // outside in a yard is an invisible wall there (Comano's Cerreto bend, review #16). Two edges
  // that share no vertex are nearest at an end of one, so each vertex against each edge it does
  // not end finds them, bar the vertex's own edge, however short, met at the neighbour vertex.
  for (let k = 0; k < n; k++) {
    const vx = dm[2 * k]! / 10,
      vy = dm[2 * k + 1]! / 10
    for (let j = 0; j < n; j++) {
      if (j === k || (j + 1) % n === k) continue
      const [ax, ay, bx, by] = edge(j).map((v) => v / 10) as [number, number, number, number]
      const dx = bx - ax,
        dy = by - ay
      const t = Math.max(0, Math.min(1, ((vx - ax) * dx + (vy - ay) * dy) / (dx * dx + dy * dy)))
      if ((t === 0 && j === (k + 1) % n) || (t === 1 && (j + 2) % n === k)) continue
      const d = Math.hypot(ax + t * dx - vx, ay + t * dy - vy)
      if (d < NARROWEST)
        fail(`leaves a strip ${d.toFixed(1)} m wide between vertex ${k} and edge ${j}`)
    }
  }
  for (let i = 0; i < n; i++)
    if (!inRects(rects, mask[2 * i]!, mask[2 * i + 1]!))
      fail(`has vertex ${i} outside its rectangles`)
  // Each edge in the rectangles: cut where it crosses any rectangle's side, the middle of every
  // piece between the cuts lies in one (a piece is in or out of each rectangle all along, and the
  // rectangles are closed).
  for (let i = 0; i < n; i++) {
    const [ex, ey, fx, fy] = edge(i),
      [ax, ay, bx, by] = [ex / 10, ey / 10, fx / 10, fy / 10]
    const ts = [0, 1]
    for (const [x0, y0, x1, y1] of rects) {
      if (bx !== ax) ts.push((x0 - ax) / (bx - ax), (x1 - ax) / (bx - ax))
      if (by !== ay) ts.push((y0 - ay) / (by - ay), (y1 - ay) / (by - ay))
    }
    const cuts = ts.filter((t) => t >= 0 && t <= 1).sort((s, t) => s - t)
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t = (cuts[k]! + cuts[k + 1]!) / 2
      if (!inRects(rects, ax + (bx - ax) * t, ay + (by - ay) * t))
        fail(`leaves its rectangles on edge ${i}`)
    }
  }
  // Its inside in the rectangles too: their sides cut the box round them into cells each wholly in
  // or wholly out of them, and with no edge leaving them, a cell they miss is wholly in or out of
  // the mask, so its centre decides (a mask round a hole in a donut of rectangles fails here).
  const xs = [...new Set(rects.flatMap((r) => [r[0], r[2]]))].sort((a, b) => a - b),
    ys = [...new Set(rects.flatMap((r) => [r[1], r[3]]))].sort((a, b) => a - b)
  for (let a = 0; a + 1 < xs.length; a++)
    for (let b = 0; b + 1 < ys.length; b++) {
      const x = (xs[a]! + xs[a + 1]!) / 2,
        y = (ys[b]! + ys[b + 1]!) / 2
      if (!inRects(rects, x, y) && insideRing(mask, x, y))
        fail("encloses ground outside its rectangles")
    }
}

/** Whether (x, y), on no edge of the flat ring, lies inside it (even-odd). */
const insideRing = (ring: ReadonlyArray<number>, x: number, y: number): boolean => {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i]!,
      yi = ring[i + 1]!,
      xj = ring[j]!,
      yj = ring[j + 1]!
    if (yi > y !== yj > y && x < xi + ((y - yi) * (xj - xi)) / (yj - yi)) inside = !inside
  }
  return inside
}

/** Every tile any of `rects` meets (more than along its edge), south to north, then west to east. */
export const tilesOf = (rects: ReadonlyArray<Rect>): Region["tiles"] => {
  const keys = new Set<string>(),
    tiles: Array<{ i: number; j: number }> = []
  for (const [minX, minY, maxX, maxY] of rects) {
    const { i0, i1, j0, j1 } = tileRange({ minX, minY, maxX, maxY })
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++)
        if (!keys.has(`${i}_${j}`)) {
          keys.add(`${i}_${j}`)
          tiles.push({ i, j })
        }
  }
  return tiles.sort((a, b) => a.j - b.j || a.i - b.i)
}

/** A region of `parts` with its tree lattice at `anchor`, its bounds the box round every rectangle. The masks are checked where one is built (`REGION`, and the test of every region's). */
const regionOf = (
  {
    key,
    id,
    file,
    test,
    ownTerrain = false,
    ownOsm = false,
  }: Pick<Region, "key" | "id" | "file" | "test"> & {
    readonly ownTerrain?: boolean
    readonly ownOsm?: boolean
  },
  origin: Region["origin"],
  parts: ReadonlyArray<Part>,
  anchor: Region["anchor"],
): Region => {
  const rects = parts.flatMap((p) => p.rects)
  const [minX, minY, maxX, maxY] = rectsBox(rects)
  return {
    key,
    id,
    file,
    test,
    ownTerrain,
    ownOsm,
    origin,
    parts,
    bounds: { minX, minY, maxX, maxY },
    tiles: tilesOf(rects),
    anchor,
  }
}

/**
 * Every Lunigiana part, in build order: `fetch-rt` mosaics every part's LiDAR in this order and
 * `pick-lidar` replays the earlier parts' before a part's own candidates, so a later part's tiles
 * never take a cell an earlier part's give. `lucido`: lat 44.1069–44.1968, lon 10.0937–10.1913,
 * the whole Lucido catchment, ridge to ridge, plus the Aulella side by Gragnola and Codiponte.
 */
export const PARTS: ReadonlyArray<Part> = [
  { key: "lucido", title: "Valle del Lucido", rects: [[-2900, -6100, 4900, 3900]] },
  {
    key: "fivizzano",
    title: "Fivizzano, Casola and the upper Aulella",
    // The issue's L (#17), and two rectangles of Lucca land the runbook's critic added (step 2.3 of
    // the map-part skill) so no permanent edge cuts a village: Pieve San Lorenzo, Novella and
    // Renzano whole (x 5700…6700), and Magliano, Varliano and Montale (x 10100…10600).
    rects: [
      [-5300, 3900, 10100, 13000],
      [4900, -900, 5700, 3900],
      [5700, 2900, 6700, 3900],
      [10100, 4600, 10600, 7800],
    ],
    // The rectangles less Emilia-Romagna at Cima Belfiore: Regione Toscana's regional border as OSM
    // maps it (ways 783897858, 866778403 and 443598856, admin_level 4, fetched 2026-11-04), in the
    // local frame to 0.1 m, from x 10100 to y 13000; round the summit, whose peak node 577763720 at
    // (9705.5, 12014.0) OSM puts 3.6 m beyond the border (the landmark point (9706, 12014) 4.1 m),
    // it bends out to (9726, 12014), so the summit plays.
    mask: FIVIZZANO_MASK,
  },
  {
    key: "fosdinovo",
    title: "Fosdinovo, the Bardine valley and the Apuan foothills",
    rects: [[-11500, -6100, -2900, 3900]],
    // The rectangle less Carrara's corner (issue #18): south of the line 1 km beyond the extent's
    // comuni (OSM's admin_level 8 relations, fetched 2026-11-07 from the OSM API, buffered 1 km and
    // simplified to 2 m) and east of x −4000, where the runbook's critic (step 2.3) bent it
    // out so that Castelpoggio, 1.3 km into Carrara, plays whole and the SP73 through it leaves the
    // play area once, toward Gragnana. Castelnuovo Magra, Sarzana and Luni play (#12 has landed).
    mask: FOSDINOVO_MASK,
  },
  {
    key: "aulla",
    title: "Aulla and the Magra–Aulella–Taverone confluence",
    rects: [[-22100, 3900, -5300, 13000]],
    // The rectangle less Liguria's Calice al Cornoviglio and the sliver of Follo in its west corner
    // (issue #19): Regione Toscana's border as those comuni's OSM admin_level 8 relations (42939,
    // 42908, fetched 2026-11-16 from the OSM API) draw it, simplified to 5 m. Bolano's land north of
    // y 3900 (relation 42917, fetched 2026-11-21, simplified to 5 m) plays since Sarzana's part
    // (issue #20) plays Bolano whole, so the two parts meet along y 3900 from x −21568.6 east.
    mask: AULLA_MASK,
  },
  {
    key: "sarzana",
    title: "Sarzana and the lower Val di Magra",
    rects: [[-23100, -8500, -11500, 3900]],
    // The rectangle less La Spezia's and Lerici's suburbs and the Gulf (issue #20): the extent's
    // comuni (Sarzana, Santo Stefano di Magra, Vezzano Ligure, Arcola, Aulla, Fosdinovo, Podenzana),
    // Bolano whole, Follo and Calice al Cornoviglio within 1 km of the extent and the SP10 between
    // Piano di Follo and Piana Battolla within 80 m, and Lerici east of x −17000, as their OSM
    // admin_level 8 relations draw them (fetched 2026-11-21 from the OSM API); La Spezia and the
    // rest of Lerici stop at the comune border on the ridge, and no sea lies within 1 km of the
    // extent. Where an edge cut a cluster of buildings the runbook's critic (step 2.3)
    // found, the edge bends round the cluster: out where most of it lay inside, in where most lay
    // outside, never into the extent's comuni. Simplified to 5 m. Where La Spezia's border runs down
    // Via San Venerio's centreline (x −22062…−22006), the edge runs 12 m west of it, so the road plays
    // whole and its traffic keeps clear of the outline's wall. Three villages inside reached the rest
    // of the road network only past that ring, so it bends round their link roads (the user's choice,
    // issue #249, over keeping them out of play): Valeriano's Via Montalbano (OSM way 299446212, 28 m
    // of it past the ring), Monti di San Lorenzo's Località Monti San Lorenzo (129307162, 190 m) and
    // Canarbino's Via Canarbino along the ridge (299444618 to 1340323995, 2.2 km), each the way out
    // with the least road past the ring. Each road's centreline is buffered by half its class's width
    // + 12 m, as the coast's and the Cisa's bends, and the pocket between it and the ring filled, as a
    // mask is one simple ring: 0.56 km², 0.46 km² of it the hillside inside Via Canarbino's loop. The
    // union is closed by 3 m by the bends and simplified to 0.5 m there; the rest of the ring keeps
    // its vertices.
    mask: SARZANA_MASK,
  },
  {
    key: "bagnone",
    title: "Bagnone and its valley up to the Sillara–Matto–Marmagna ridge",
    rects: [[-13500, 13000, -4500, 26000]],
    // The rectangle less Emilia-Romagna beyond the ridge (issue #22): Regione Toscana's regional
    // border as OSM maps it (the admin_level 4 ways 783899191, 783873496 and 783883005 in the
    // rectangle, of relations 41977 and 42611, fetched 2026-12-08), in the local frame, simplified
    // to 5 m. The ridge's summits and passes stand on the border (Monte Brusà's node 279303239 1.9 m
    // beyond it, Passo delle Guadine's 388404497 0.1 m): round each landmark on it (Monte Sillara,
    // Nuda di Iera, Monte Brusà, the passi di Badignana, delle Guadine and Compione, `LANDMARKS` in
    // districts.ts) the edge drops its vertices within 30 m and bulges out 20 m beyond the node, 20 m
    // either side along the border, so each plays with 20 m round it (the user's choice, as
    // Belfiore's bend, #17). The east edge stays at x −4500 (the user's choice): Tavernelle,
    // Taponecco and Varano, 100–180 m east of it, are Comano's (#23), which joins it there.
    mask: BAGNONE_MASK,
  },
  {
    key: "comano",
    title: "Comano, the Lagastrello and the Cerreto",
    rects: [[-4500, 13000, 9000, 22400]],
    // The rectangle less Emilia-Romagna beyond the ridge (issue #23): Regione Toscana's regional
    // border as OSM maps it (the admin_level 4 ways 783873499, 847730657, 783879478, 783879481,
    // 783897858 and 866778403 in the rectangle, of relations 41977 and 42611, fetched 2026-12-08),
    // in the local frame, simplified to 5 m, from Bagnone's seam vertex (-4500, 22007.1) to
    // Fivizzano's (8939.6, 13000): a ring of 135 vertices, bent at the landmarks and the Cerreto.
    // Each bend is that ring's union with its shapes: round each landmark on the border (Monte La
    // Nuda 0.7 m beyond it, Monte Alto 3.6 m and Punta Buffanaro 2.7 m inside, `LANDMARKS` in
    // districts.ts) a 20 m disc round its node, so it plays with 20 m round it and the edge
    // otherwise follows the border, as Bagnone's bends (#22; bends set along the nearest stretch of
    // border cut Tuscany beside the two summits that stand in a V of it). At Passo del Cerreto the
    // border runs along the roads: the SS63 leaves Toscana at the pass's node, the SP58 to Crocetta
    // runs up to 65 m into Emilia for 669 m, and 3 of the pass's 8 buildings stand past it. There
    // the shapes are the pass's disc, the SS63 to its service ways' join, those ways and the SP58
    // from the pass to the track to Crocetta (each centreline buffered by half its class's width +
    // 12 m) and the pass's buildings (buffered 12 m), so the roads drive whole (the user's choice,
    // issue #23). Each union is closed (dilated, then eroded, by 3 m), so it fills every gap
    // narrower than 6 m between its shapes (the Cerreto's buffers left a needle of Emilia 1.7 m
    // wide between the pass's house and shed, which the outline walled in their yard), traced on a
    // 0.25 m raster and simplified to 0.5 m, the discs padded by the simplification and half a
    // cell's diagonal: each summit's node lies 20.3–20.4 m inside the edge, the bends take in 880,
    // 339 and 212 m² round La Nuda, Monte Alto and Punta Buffanaro and 0.0384 km² of Emilia at the
    // Cerreto, whose node lies 43.9 m inside the edge, and the ring has 201 vertices.
    mask: COMANO_MASK,
  },
  {
    key: "pontremoli",
    title: "The middle Magra: Villafranca, Filattiera, Mulazzo and Pontremoli",
    rects: [[-24700, 11900, -13500, 26000]],
  },
  {
    key: "coast",
    title: "The coast: Bocca di Magra, Marinella, Luni and Montemarcello",
    rects: [
      [-15000, -15000, -4600, -6100],
      [-15300, -11700, -15000, -10800],
      [-4600, -9300, -4500, -9100],
    ],
    // The rectangle (issue #21) ∩ the extent's comuni + 1 km, with the sea west of the coast's
    // perpendicular at the Parmignola's mouth, bent out once round the drivable road loops within 150 m
    // (the user's choice, 2026-12-09, over the comune border, which drops Carrara's Avenza whole).
    // The extent's comuni in the rectangle (Sarzana, Ameglia, Luni, Castelnuovo Magra, Arcola,
    // Fosdinovo), as their OSM admin_level 8 relations draw them (fetched 2026-12-09 from the OSM
    // API), buffered 1 km, and Sarzana's overlap (x −15000…−11500, y −8500…−6100) whole; the sea
    // is what OSM's natural=coastline (Overpass, 2026-12-09) leaves on its right, kept west of the
    // line from the Parmignola's mouth (−8888.8, −13014.4), where Regione Toscana's admin_level 4
    // way 784022736 ends on the coast, perpendicular to it to (−10314.5, −15000). Simplified to 5
    // m. Where a drivable road leaves the play area and comes back within 150 m of the edge (the
    // runbook's critic, step 2.3), the edge bends out round it: the mask united with the
    // road's centreline outside it, buffered by half its class width + 12 m (as Via San Venerio's
    // and the Cerreto's bends), then simplified to 5 m again. One round only, by the user's choice:
    // the 29 loops the critic finds on that mask within 150 m (+0.11 km²). The loops those bends
    // cross (Marina di Carrara's streets, Viale Galileo Galilei, Via Battilana) stay cut, as do the
    // loops reaching more than 150 m out (Via Moneta 805 m, Via Monteverde 790 m, Lerici's tracks up
    // to 629 m). Two thin rectangles hold the bends over x −15000 (the SP28 at Zanego and three
    // tracks) and x −4600 (Via Nuova di Fontia).
    mask: COAST_MASK,
  },
  {
    key: "cisa",
    title:
      "The Cisa, Brattello and Cirone passes: the upper Pontremolese and the source of the Magra",
    rects: [[-28800, 26000, -9000, 35000]],
    // The rectangle less Emilia-Romagna beyond the ridge (issue #25): Regione Toscana's regional
    // border as OSM maps it (the admin_level 4 ways 783873487, 783892645, 783892643, 783892646
    // and 783899191, fetched 2026-12-10), in the local frame, simplified to 5 m, from Bagnone's
    // seam vertex (-10476, 26000) round to x -28800, which it meets at y 28133.5: 130.26 km².
    // That ring is unioned with three kinds of bend:
    // - round each landmark on the border (Passo della Cisa 2.2 m beyond it, the Santuario della
    //   Madonna della Guardia 10.5 m and Monte Orsaro 3.5 m beyond, Passo di Cirone 8.4 m and
    //   Monte Marmagna 4.7 m inside, `LANDMARKS` in districts.ts) a 20.6 m disc round its node,
    //   so it plays with 20 m round it (Bagnone's and Comano's bends, #22 and #23);
    // - at Passo della Cisa, where the pass's houses stand in Emilia (Berceto), the Cerreto's bend
    //   (#23): the pass's two clusters and the Santuario with its neighbour (11 buildings, each
    //   buffered 12 m), its steps and their landing (half their class's width + 12 m) and the SS62
    //   from the pass to its last house, 144 m (3.5 + 12 m), so the pass plays as a place to stop
    //   (the user's choice, issue #25); 0.011 km² of Emilia;
    // - one round of bends round the 13 drivable loops the runbook's critic (step 2.3)
    //   found leaving across the border and coming back within 150 m of it, all farm tracks: each
    //   loop's stretch beyond the simplified border, buffered by half its class's width + 12 m,
    //   and the pocket between it and the border filled, so the tracks drive whole (the coast's
    //   rule, #21, the user's choice on issue #25); the loops these bends cross, and the longer
    //   ones (the SP39's past Brattello, the SP108's at Cirone, tracks up to 809 m out), stay cut.
    // The union is closed (dilated, then eroded, by 3 m, mitred), clipped to the rectangle and
    // simplified to 0.5 m: 487 vertices, 130.38 km², 0.13 km² of them Emilia's.
    mask: CISA_MASK,
  },
  {
    key: "zeri",
    title: "Zeri, the Gordana and Teglia valleys, the Rossano plateau and the Passo dei Due Santi",
    rects: [
      [-36300, 13400, -24700, 28200],
      [-26000, 13300, -25800, 13400],
    ],
    // The rectangle (issue #26) ∩ the extent's comuni + 1 km, less Emilia-Romagna beyond the
    // ridge: Zeri, Pontremoli and Mulazzo as their OSM admin_level 8 relations (43014, 43060,
    // 43005) draw them, buffered 1 km, on this side of the border with Emilia-Romagna as OSM maps
    // it (the admin_level 4 ways 27975327, 27975140, 783873488, 783873487 and 783892645), both
    // fetched 2026-12-10, in the local frame, simplified to 5 m: 96.66 km². The rectangle's corner
    // x −28800…−24700, y 26000…28200 is cisa's mask's, so the part meets cisa at y 26000 and at
    // x −28800 up to the border's crossing, cisa's vertex (−28800, 28133.5), and pontremoli at
    // x −24700, straight seams. That is unioned with:
    // - round each landmark on the border (Monte Gottero 14.9 m beyond it, Fabei 0.9 m beyond, Foce
    //   dei Tre Confini 1.0 m and the Passo dei Due Santi 42.0 m inside, `LANDMARKS` in
    //   districts.ts) a 20.6 m disc round its node (Bagnone's, Comano's and the Cisa's bends);
    // - at the Passo dei Due Santi, whose chapel (179875038) and its neighbour (1574261767) stand
    //   1.4 and 8.7 m into Emilia (Albareto), the Cerreto's bend (#23): each + 12 m, and the track
    //   from the pass to the last of them, 50.5 m (half its class's width + 12 m);
    // - the same rule round the Zum Zeri ski area, whose piste 49049392 runs 88.1 m beyond the
    //   border, up to 5.8 m: the OSM ski area (landuse=winter_sports 334551085, up to 39.4 m
    //   beyond) and every piste and lift line + 12 m, 0.025 km² of Emilia, so every piste and lift
    //   has 11.8 m or more of play round its line;
    // - one round of bends round the 4 drivable loops the runbook's critic (step 2.3) found
    //   leaving and coming back within 150 m (the coast's rule, #21): the tracks north of the pass
    //   (449233122, 44367523, 1306105845; 107 m out), Il Pirolo's road (295027010, 335357101;
    //   138 m), track 364110305 with 364114526 (46 m) and track 77388187 (3 m) below y 13400, which
    //   the second, thin rectangle holds; each loop's stretch outside, buffered by half its class's
    //   width + 12 m, the pockets between it and the edge filled.
    // The union is closed (dilated, then eroded, by 3 m, mitred), clipped to the rectangles and
    // simplified to 0.5 m: 338 vertices, 96.72 km² (Zeri 69.66, Pontremoli 10.60, Mulazzo 1.43,
    // Liguria 14.99, Emilia 0.05). The SP5 over the Passo del Rastrello leaves the play area once and
    // Rossano's road to Zeri (Via Rossano, the SP36) lies wholly in it. Known limits, the 15 loops
    // one round leaves: the SP32's dips below y 13400 (267–779 m out, the extent's edge), the road
    // past Il Pirolo's bend (328 m), Case Castellaro's roads (364125270 177 m, 229339733 422 m),
    // Torpiana's tracks and streets (191–991 m, one the SP5 with track 1209190954), the SP25 by
    // Airola (589 m), the SP5's tracks by Valgiuncata (1409 m) and Albareto's tracks from the
    // Passo dei Due Santi (1527 m).
    mask: ZERI_MASK,
  },
]

const LUNIGIANA_ORIGIN = { lat: 44.16175, lon: 10.13 }
// Each anchor is its first part's south-west corner.
const LUNIGIANA_ANCHOR = { x: -2900, y: -6100 }
const LUNIGIANA = regionOf(
  { key: "lunigiana", id: "lunigiana", file: "monzone", test: false },
  LUNIGIANA_ORIGIN,
  PARTS,
  LUNIGIANA_ANCHOR,
)
const lucido = PARTS[0]!.rects[0]!

/**
 * The test regions, each built from Lunigiana's inputs on its origin and anchor (so a tree stands
 * where it does on the shipped map, with the same id):
 * - `lunigiana-l`: two rectangles of lucido in an L, 6 of its tiles. The leg, x −2400…0 by y
 *   0…3900, holds Monzone (its station, the Carabinieri, the start) and Gragnola's rail layout to
 *   lucido's north edge; the foot, x 0…2400 by y 0…1400, Equi Terme and its station. The notch, round
 *   Fazzano, Casciana and Codiponte, is real land, so roads leave the play area across its two sides
 *   and are capped there (`l-region.map-test.ts`, which CI runs on it).
 * - `lunigiana-lucido`: part lucido alone, as the shipped map was before Fivizzano joined it (issue
 *   #17): what `x3-region.map-test.ts` compares the 3x with, built by hand as the 3x is.
 * - `lunigiana-3x`: lucido between two rectangles of terrain only, as wide as it, 3 times its built
 *   terrain and 78 tiles; a mask on lucido's rectangle keeps the play area lucido's. Past lucido the
 *   terrain is the tile files' where Lunigiana's grown box filled them (x ≈ −4050…6050, and north
 *   of y ≈ 1950 from x ≈ −5350 to 10650) and their edge drawn on elsewhere (`loadDtm`), for the
 *   build's memory and time and the cars round Monzone (docs/map.md, "Test regions").
 */
const TEST_REGIONS: ReadonlyArray<Region> = [
  regionOf(
    { key: "lunigiana-l", id: "lunigiana", file: "lunigiana-l", test: true },
    LUNIGIANA_ORIGIN,
    [
      {
        key: "lucido-l",
        title: "Valle del Lucido, an L from Gragnola to Equi Terme",
        rects: [
          [-2400, 0, 0, 3900],
          [0, 0, 2400, 1400],
        ],
      },
    ],
    LUNIGIANA_ANCHOR,
  ),
  regionOf(
    { key: "lunigiana-lucido", id: "lunigiana", file: "lunigiana-lucido", test: true },
    LUNIGIANA_ORIGIN,
    [PARTS[0]!],
    LUNIGIANA_ANCHOR,
  ),
  regionOf(
    { key: "lunigiana-3x", id: "lunigiana", file: "lunigiana-3x", test: true },
    LUNIGIANA_ORIGIN,
    [
      {
        key: "lucido-3x",
        title: "Valle del Lucido between two of terrain only",
        rects: [[-10700, -6100, -2900, 3900], lucido, [4900, -6100, 12700, 3900]],
        mask: rectRing(lucido),
      },
    ],
    LUNIGIANA_ANCHOR,
  ),
]

const regions: ReadonlyArray<Region> = [
  LUNIGIANA,
  regionOf(
    { key: "cesena", id: "cesena", file: "cesena", test: false },
    { lat: 44.1391, lon: 12.2429 },
    [
      {
        key: "cesena",
        title: "Adriatic coast to Mercato Saraceno",
        rects: [[-10_000, -24_000, 19_000, 10_000]],
      },
    ],
    { x: -2000, y: -2000 },
  ),
  ...TEST_REGIONS,
]

/** Selects a known region by its key (`--region <key>` or `--region=<key>`), defaulting to the original map; invalid input fails before I/O. */
export const regionFromArgs = (args: ReadonlyArray<string>): Region => {
  const index = args.indexOf("--region"),
    joined = args.find((a) => a.startsWith("--region="))
  const key =
    joined === undefined
      ? index < 0
        ? "lunigiana"
        : args[index + 1]
      : joined.slice("--region=".length)
  const region = regions.find((candidate) => candidate.key === key)
  if (region === undefined)
    throw new Error(
      `Unknown or missing region: ${key ?? "--region requires a name"} (use one of ${regions.map((r) => r.key).join(", ")})`,
    )
  return region
}

/** Where the build writes `region`'s files, from the repository root: beside the game's map code, or a test region's in the gitignored `test-maps`. */
export const mapDir = (region: Pick<Region, "test">): string =>
  region.test ? "test-maps" : "src/sim/map"

/** Where `fetch-rt` writes the DTM mosaic `region` is built on, from the repository root: its own folder, or Lunigiana's. */
export const dtmDir = (region: Region): string =>
  region.ownTerrain ? `data/raw/rt/${region.key}` : "data/raw/rt"

/** Where `fetch-rt` writes a Lunigiana part's land cover (the UCS 2019), from the repository root (issue #17). */
export const ucsFile = (part: Pick<Part, "key">): string => `data/raw/rt/ucs/${part.key}.json.gz`

/** Where `fetch-rt` writes a Lunigiana part's dated footprints, from the repository root, without the extensions (`readShp`). */
export const sedimiFile = (part: Pick<Part, "key">): string => `data/raw/rt/sedimi/${part.key}`

/** Where `fetch-lig` writes a part's Regione Liguria sources (NC5, the DTM's crops, the land use), from the repository root (issue #12). */
export const ligDir = (part: Pick<Part, "key">): string => `data/raw/lig/${part.key}`

/** Where `fetch-istat` writes the census sections of `region`'s map, from the repository root. */
export const censusPath = (region: Pick<Region, "id">): string =>
  `data/raw/istat/${region.id}.json.gz`

/** Where `fetch-rer` writes Regione Emilia-Romagna's land use over Cesena's map, from the repository root. */
export const RER_LAND_USE = "data/raw/cesena/uso-suolo.json.gz"

/** Where `fetch-osm` writes a part's OpenStreetMap extract, from the repository root (issue #7). */
export const osmFile = (part: Pick<Part, "key">): string => `data/raw/osm/${part.key}.osm.gz`

/**
 * The parts whose fetched inputs (OSM, land cover) `region` is built from, in order: its own, or a
 * test region's built from Lunigiana's inputs, Lunigiana's.
 */
export const inputParts = (region: Region): ReadonlyArray<Part> =>
  region.test && !region.ownOsm ? PARTS : region.parts

/**
 * The parts whose Regione Toscana land cover (`ucsFile`) the build of `region` reads: its input
 * parts, but none for a region with terrain of its own, which `fetch-rt` writes none for.
 */
export const ucsParts = (region: Region): ReadonlyArray<Part> =>
  region.ownTerrain ? [] : inputParts(region)

/**
 * The OSM extracts the build of `region` merges, in this order (`readOsms`), from the repository
 * root: its parts'. A test region, built from Lunigiana's inputs, reads Lunigiana's parts' (`PARTS`)
 * instead, but for one with OSM of its own.
 */
export const osmFiles = (region: Region): Array<string> =>
  inputParts(region).map((part) => osmFile(part))

/** Build region for this Node invocation, fixed before the geometry modules load. */
export const REGION = regionFromArgs(globalThis.process?.argv?.slice(2) ?? [])
// A tool fails here on a bad mask. The game (no `process`) takes the masks as data: checking them cost the phone 215 ms of every load.
if (globalThis.process !== undefined) for (const part of REGION.parts) checkMask(part)

/** Every part in Lunigiana's frame, each once (`lunigiana-lucido` shares lucido): its own, then its test regions'. */
const LUNIGIANA_PARTS = [...new Set([...PARTS, ...TEST_REGIONS.flatMap((r) => r.parts)])]

/**
 * The region a Lunigiana part belongs to: Lunigiana for its own parts, lucido too though
 * `lunigiana-lucido` is built of it, and the test region for a test region's.
 */
export const regionOfPart = (part: Part): Region =>
  PARTS.includes(part) ? LUNIGIANA : (TEST_REGIONS.find((r) => r.parts.includes(part)) ?? LUNIGIANA)

/**
 * The Lunigiana part with `key`, a test region's included; throws naming the known keys, so a tool
 * run without one says what to pass, and when the build region is not Lunigiana, whose local frame
 * the parts' rectangles are in.
 */
export const partOf = (key: string | undefined): Part => {
  if (REGION.id !== LUNIGIANA.id)
    throw new Error(`parts belong to the Lunigiana map, not --region ${REGION.id}`)
  const part = LUNIGIANA_PARTS.find((p) => p.key === key)
  if (part === undefined)
    throw new Error(
      `unknown part ${key}: use one of ${LUNIGIANA_PARTS.map((p) => p.key).join(", ")}`,
    )
  return part
}
