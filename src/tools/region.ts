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
//   `pontremoli`, `coast` and `cisa`. The part tools (`rt-index`, `pick-sheets`, `pick-lidar`,
//   `coverage`, `footprint-check`), `fetch-rt`, `fetch-lig` and `fetch-osm` take parts from here,
//   and each part has an OSM extract of its own (`osmFile`), which the build merges with its
//   region's others'.

// The game loads this module (through geometry.ts), so it imports no Node built-in
// (`src/__tests__/browser.test.ts`).
import type { MapId } from "../maps.ts"
import { tileRange } from "../sim/map/kinds.ts"

/** A rectangle [minX, minY, maxX, maxY] in local metres. */
export type Rect = readonly [number, number, number, number]

/** A part of a map: its key (the tools' argument), its title, its rectangles and its mask. */
export interface Part {
  readonly key: string
  readonly title: string
  readonly rects: ReadonlyArray<Rect>
  /**
   * The part's play area where it is less than its rectangles: one simple counter-clockwise flat
   * ring [x0, y0, x1, y1, ...] on 0.1 m, inside the rectangles (`checkMask`). Without one, the
   * part plays over the whole of its rectangles.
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
   * The south-west corner of the tree lattice and its masks, local metres on the 4 m bank cells
   * (trees.ts): set once, where the first part's corner was, and never moved, so no lattice tree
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
const NARROWEST = 2.5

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
  // No strip of play, or of the ground beyond it, narrower than the widest vehicle (the truck's
  // 2.45 m, vehicles.ts) between two edges: the outline walls both its sides, so a needle of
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

/** A region of `parts` with its tree lattice at `anchor`, each mask checked, its bounds the box round every rectangle. */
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
  for (const part of parts) checkMask(part)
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
    // The issue's L (#17), and two rectangles of Lucca land the runbook's critic added (issue #3,
    // step 1) so no permanent edge cuts a village: Pieve San Lorenzo, Novella and Renzano whole
    // (x 5700…6700), and Magliano, Varliano and Montale (x 10100…10600).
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
    mask: [
      4900, -900, 5700, -900, 5700, 2900, 6700, 2900, 6700, 3900, 10100, 3900, 10100, 4600, 10600,
      4600, 10600, 7800, 10100, 7800, 10100, 11909.4, 10029.7, 11854.3, 9924.6, 11826.6, 9756,
      11948.9, 9730.6, 11968.6, 9726, 12014, 9703.5, 12042.7, 9685, 12202.9, 9664.6, 12284.8,
      9637.1, 12311.8, 9611.9, 12346.1, 9568.7, 12370.3, 9515.7, 12425.9, 9464.3, 12475, 9452.4,
      12482.6, 9366.5, 12544.1, 9324.9, 12579, 9262.6, 12597, 9221.6, 12619.4, 9147.2, 12669.2,
      9124, 12762, 9091.3, 12779.6, 9048.6, 12851, 9008.5, 12876.5, 8992.6, 12901.4, 8978.2,
      12918.1, 8966.6, 12942.4, 8954.2, 12968.3, 8939.6, 13000, -5300, 13000, -5300, 3900, 4900,
      3900,
    ],
  },
  {
    key: "fosdinovo",
    title: "Fosdinovo, the Bardine valley and the Apuan foothills",
    rects: [[-11500, -6100, -2900, 3900]],
    // The rectangle less Carrara's corner (issue #18): south of the line 1 km beyond the extent's
    // comuni (OSM's admin_level 8 relations, fetched 2026-11-07 from the OSM API, buffered 1 km and
    // simplified to 2 m) and east of x −4000, where the runbook's critic (issue #3, step 1) bent it
    // out so that Castelpoggio, 1.3 km into Carrara, plays whole and the SP73 through it leaves the
    // play area once, toward Gragnana. Castelnuovo Magra, Sarzana and Luni play (#12 has landed).
    mask: [
      -11500, -6100, -4000, -6100, -4000, -5025.3, -3930.1, -5065.9, -3817.1, -5114.9, -3734.8,
      -5140.8, -3650.5, -5159.4, -3517.6, -5174.5, -3368.6, -5196.5, -3293.7, -5202.3, -3213.7,
      -5203.1, -3140.3, -5200.3, -3070, -5192.8, -2988.6, -5263.4, -2900, -5324.9, -2900, 3900,
      -11500, 3900,
    ],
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
    mask: [
      -15723.6, 3900, -5300, 3900, -5300, 13000, -22100, 13000, -22100, 11926.4, -22055, 11905.7,
      -22066.8, 11851.6, -22025.1, 11782, -22021, 11327.1, -21923.8, 11223.1, -21926, 10833.3,
      -21919.5, 10790.5, -21622.8, 10293.2, -21432.8, 9897, -21543.5, 9698.2, -21621.3, 9617.7,
      -21638.1, 9492.3, -21602.5, 9348.5, -21582.3, 9179.8, -21525.4, 9013.9, -21504.2, 8907.9,
      -21518.9, 8745, -21574.5, 8363.5, -21681, 8336.5, -21868.6, 8224.6, -21904.5, 8150.5, -21887,
      8145.2, -21804.4, 8032.7, -21741.5, 7976.1, -21652.4, 7914.6, -21622.6, 7830.7, -21537.2,
      7723.9, -21434.5, 7665.5, -21362.4, 7612.2, -21329.8, 7543.7, -21252.7, 7426.5, -21149.1,
      7438.4, -21107.5, 7435.7, -21015.1, 7405, -20881.6, 7322, -20725.5, 7159, -20616.5, 7126,
      -20580.1, 7105.7, -20582, 6920.2, -20599.6, 6746.8, -20627.1, 6634.8, -20647.8, 6476.8,
      -20636.5, 6408.6, -20676.6, 6369.4, -20705.1, 6323.7, -20784.7, 6264.9, -20834.2, 5998.3,
      -20860.2, 5946.8, -20861.1, 5840.4, -20891.6, 5732, -20885.4, 5691.6, -20858.9, 5647.2,
      -20924.8, 5594.5, -20982.3, 5506.9, -21045.9, 5468.5, -21052.5, 5452.7, -21026.1, 5396,
      -21029.4, 5371.9, -21132.9, 5279.1, -21147.7, 5210.1, -21141.3, 5086.4, -21148.7, 5039.3,
      -21155.5, 5017.3, -21203.6, 4948, -21217.6, 4901, -21182.9, 4858.5, -21172.4, 4833.8,
      -21178.8, 4786.6, -21199.3, 4732.7, -21202.8, 4685.7, -21214.6, 4661.2, -21250.1, 4631.6,
      -21268.5, 4576.2, -21318.8, 4549.7, -21346.7, 4463.6, -21385.6, 4416.8, -21403.1, 4366.4,
      -21452.8, 4296.8, -21463.5, 4238.1, -21456.8, 4160.9, -21545.7, 4023.4, -21550.8, 3950.3,
      -21568.6, 3900, -20310.5, 3900,
    ],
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
    // extent. Where an edge cut a cluster of buildings the runbook's critic (issue #3, step 1)
    // found, the edge bends round the cluster: out where most of it lay inside, in where most lay
    // outside, never into the extent's comuni. Simplified to 5 m. Where La Spezia's border runs down
    // Via San Venerio's centreline (x −22062…−22006), the edge runs 12 m west of it, so the road plays
    // whole and its traffic keeps clear of the outline's wall.
    mask: [
      -23100, -141.6, -23100, -1184.6, -23026.2, -1148.1, -22996.9, -1144.6, -23010.5, -1245,
      -23042.3, -1323, -23038.2, -1348.3, -23000, -1386.7, -22979.9, -1420.6, -22907.6, -1701,
      -22825.2, -1880.2, -22817.8, -1925.3, -22824.3, -1934.7, -22869.7, -1941.2, -22890.7, -1902.8,
      -22924.3, -1891.6, -23003.7, -1958.9, -22929.3, -2080.6, -22896.1, -2070.7, -22777.3, -2060.5,
      -22712.5, -2081.7, -22606.3, -2102.9, -22574.7, -2128.3, -22541.4, -2189.9, -22516.7, -2303.7,
      -22436.5, -2479.2, -22443.8, -2490.1, -22478, -2472.8, -22486.7, -2480.2, -22485.7, -2492.3,
      -22446.7, -2511.1, -22395.6, -2498.8, -22363.9, -2555.7, -22373.4, -2583.5, -22342.6, -2584.1,
      -22275.2, -2617.7, -22261, -2640.8, -22316.5, -2777.8, -22297.9, -2822, -22328.1, -2889.6,
      -22314.1, -2918.4, -22229, -2913.5, -22194.5, -2855.1, -22190.9, -2806.2, -22171.9, -2785,
      -22128.6, -2786.6, -22090.9, -2816.9, -22061.8, -2820.5, -22055.2, -2879.4, -22040.2, -2898.2,
      -22036.9, -2945.4, -22027.7, -2956.6, -22019.1, -2976.6, -22007.3, -2987, -22005.6, -3013.9,
      -22035.4, -3076.3, -22002.1, -3125.5, -22005.5, -3173.1, -21993.9, -3213.6, -21949.6, -3255.6,
      -21919.6, -3304.1, -21862.6, -3297.1, -21821.6, -3274.6, -21772.9, -3294.9, -21760, -3335.1,
      -21805.2, -3374.6, -21807.2, -3407.9, -21768.9, -3457.7, -21689.8, -3494.5, -21653.2, -3493.5,
      -21614.8, -3455.2, -21557.4, -3345.3, -21544.6, -3336, -21493.5, -3347.3, -21457.3, -3397.1,
      -21423.9, -3397.3, -21404.2, -3377.9, -21379.9, -3294.4, -21360.8, -3281.4, -21280.4, -3366.9,
      -21237.5, -3368.1, -21191.1, -3419.3, -21129.3, -3435.7, -21099.7, -3490.7, -21055.5, -3525.3,
      -20947.7, -3544, -20911.9, -3535, -20864.1, -3544.9, -20837.4, -3541.7, -20786.4, -3579.2,
      -20768.5, -3617.6, -20737.2, -3623.3, -20658.8, -3596.7, -20601.3, -3558.6, -20507, -3557,
      -20453.6, -3581, -20396.1, -3619.3, -20324.5, -3644.5, -20277.2, -3640.8, -20245.2, -3680.9,
      -20225.9, -3694.7, -20173.2, -3709.8, -20115.7, -3768, -19980.6, -3799.6, -19936.7, -3854.9,
      -19893.3, -3872, -19888.1, -3903.5, -19948.6, -3936.1, -19959.5, -3955.2, -19953, -4011.7,
      -19939.6, -4025, -19938.3, -4070.4, -19903.1, -4138.7, -19858.7, -4170.8, -19830.1, -4174.4,
      -19813.2, -4192.5, -19766.6, -4213.9, -19761.6, -4224.4, -19779.4, -4254.8, -19779.3, -4268.1,
      -19762.5, -4297.1, -19746.3, -4307.3, -19734.2, -4410, -19757.6, -4616.8, -19733.1, -4611.2,
      -19716.7, -4616.5, -19679.4, -4691.5, -19678.7, -4760.3, -19666.9, -4784.7, -19697, -4869.3,
      -19616.2, -5005.1, -19654.4, -5119.8, -19625.6, -5245.2, -19631, -5252.6, -19648, -5241.5,
      -19677.2, -5241.5, -19720.3, -5275.4, -19773.1, -5276.5, -19838.2, -5355, -19837.5, -5397.4,
      -19819.3, -5438.9, -19750.8, -5456.6, -19731.8, -5491.8, -19734.8, -5506, -19849.3, -5520.6,
      -20090, -5529.1, -20118.9, -5559.9, -20122.7, -5576, -20062.8, -5713.6, -20023.6, -5761.3,
      -20000.5, -5771.4, -19960.9, -5821.2, -19859.7, -5891, -19671.3, -5957.7, -19697.3, -6046.7,
      -19649.4, -6071.7, -19617.7, -6146.6, -19622.9, -6167.6, -19607.6, -6188.4, -19530.3, -6233.7,
      -19509.6, -6257, -19488.1, -6334.1, -19444.8, -6423.6, -19434.6, -6476.9, -19413.5, -6515,
      -19411.1, -6557, -19392.7, -6590.8, -19360.1, -6622.5, -19300.3, -6661.3, -19281.4, -6685.9,
      -19260.9, -6737.1, -19217.1, -6776.3, -19228.8, -6879, -19215.6, -6943.8, -19173.1, -7012.6,
      -19136.2, -7044.6, -19131.9, -7069.3, -19094.5, -7102.9, -19087.1, -7191.2, -19062.6, -7205.3,
      -19046.4, -7202.6, -19010.9, -7129.2, -18958.8, -7108, -18904, -7069.8, -18761.9, -7054,
      -18726, -6997.1, -18656.4, -6945.4, -18647.7, -6922, -18625.3, -6914.8, -18609.6, -6894.5,
      -18564.7, -6862.3, -18429.3, -6841.3, -18403.9, -6852.3, -18374, -6853.3, -18356.2, -6787.5,
      -18344.2, -6768.2, -18330.9, -6767.4, -18122.4, -7023.1, -17899, -7355.2, -17907.3, -7387.1,
      -17919.2, -7400.7, -17919.5, -7434.5, -17932.6, -7453.5, -17927.8, -7483.5, -17808.6, -7623.5,
      -17752.8, -7648.8, -17733.8, -7670, -17708.4, -7784.7, -17673.3, -7832.2, -17657.6, -7876.1,
      -17636.3, -7908.4, -17610.5, -7929.9, -17603.9, -7957, -17476, -8078.2, -17436, -8104.1,
      -17428.9, -8119.3, -17399, -8124.5, -17391.8, -8144.4, -17341.4, -8171.2, -17317, -8204.9,
      -17302.5, -8212, -17226.8, -8246.3, -17159.9, -8242.7, -17103.7, -8148.1, -17006.5, -8077.6,
      -17004.6, -8063.8, -17026.1, -8020.5, -17023.6, -7993.8, -17001.8, -7979.6, -16994.9, -8012.7,
      -16947.6, -7993.2, -16937.7, -7976.1, -16942.9, -7933.6, -16928.3, -7908.3, -16908, -7902.9,
      -16882.9, -7917.4, -16859, -7988, -16878.3, -8062.5, -16933.7, -8095.7, -16963.1, -8156.7,
      -17000, -8170.1, -17000, -8423.5, -16976.8, -8421.7, -16923.3, -8444.5, -16893.4, -8500,
      -11500, -8500, -11500, 3900, -22356.5, 3900, -22366.1, 3848.4, -22402.1, 3828.8, -22435.9,
      3846, -22486.5, 3849.2, -22515.7, 3900, -22812.1, 3900, -22843.5, 3785.6, -22859.6, 3662.5,
      -22847.2, 3647.1, -22799, 3621.8, -22791.8, 3603, -22808.3, 3575.2, -22851.6, 3569.3,
      -22862.1, 3560, -22842.4, 3382.9, -22783.8, 3180.7, -22751.5, 3093.1, -22627.8, 2848.7,
      -22431.7, 2561.8, -22374.6, 2493.6, -22375.8, 2328.9, -22365.3, 2233, -22316.8, 2045.8,
      -22279.4, 1957, -22214.7, 1834.8, -22137, 1714.7, -22067.8, 1588.9, -21978.8, 1471.7,
      -21955.5, 1404.9, -21950, 1373, -21992.1, 1202.2, -21989, 1132.2, -22049.7, 1107.7, -22049.5,
      1073, -22003.4, 985.9, -21943.9, 957.7, -21891.6, 753.8, -21872.7, 710.6, -21766.7, 605.4,
      -21774.3, 562.7, -21842.7, 518.1, -21842.7, 490, -21832.1, 468, -21895, 368.9, -21982.6,
      191.5, -22059.2, 123.6, -22196.5, 78.9, -22232, 110.2, -22264, 112, -22296.8, 53.7, -22402.6,
      33.4, -22503.9, 2.3, -22673.8, -76.8, -22873.2, -90.6, -23057.4, -137.9,
    ],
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
    mask: [
      -13500, 13000, -4500, 13000, -4500, 22007.1, -4531.5, 22077.7, -4565.1, 22099.5, -4749.9,
      22201, -4806.6, 22250.5, -4814.6, 22303.8, -4853.6, 22313, -4890.8, 22303.6, -5029.6, 22389.1,
      -5067.6, 22396.7, -5115.3, 22421.7, -5160.9, 22474.5, -5165.5, 22492.4, -5231.2, 22562.6,
      -5219.1, 22567.8, -5213.4, 22598.2, -5266.5, 22680.4, -5286.1, 22761.7, -5316.1, 22780.7,
      -5309.5, 22814.3, -5325, 22851.2, -5346.7, 22891.6, -5359.5, 22914.4, -5383.1, 22905.6,
      -5575.7, 23039.1, -5659.5, 23162.1, -5738.3, 23223.7, -5782.4, 23245.5, -5863.3, 23315, -5969,
      23352.2, -6002.7, 23347, -6016.6, 23353.5, -6067.6, 23414, -6119.1, 23500.3, -6226.2, 23463,
      -6304.4, 23494.4, -6357.5, 23483.5, -6446.2, 23488.9, -6483.4, 23483.4, -6555, 23513.6,
      -6585.4, 23499.1, -6641.5, 23499.3, -6699.6, 23487.3, -6743.6, 23512.9, -6837, 23543, -6997.4,
      23561.1, -7035.7, 23594.8, -7068.5, 23654, -7120.2, 23710.2, -7138.9, 23749.1, -7171.2,
      23774.1, -7193.7, 23777.5, -7200.5, 23821.8, -7229.6, 23873.6, -7303.2, 23926.1, -7324.1,
      23961.7, -7378.8, 24000, -7375.6, 24022.3, -7401.9, 24052.4, -7425.7, 24053.6, -7463.5,
      24046.4, -7500.5, 24102.6, -7544.2, 24112, -7585.7, 24153.6, -7618.6, 24214.1, -7683.7,
      24259.7, -7818.5, 24301.6, -7876.6, 24335.3, -7957.1, 24348.5, -8028.4, 24340.1, -8077.3,
      24350.1, -8091.1, 24362.6, -8118.2, 24358.5, -8171.2, 24393, -8309.8, 24435.6, -8353.7,
      24438.3, -8379, 24448.1, -8481.8, 24511.5, -8601, 24516, -8621.4, 24524.1, -8630.4, 24540.5,
      -8658.2, 24543.2, -8683.2, 24556.2, -8735.8, 24627.6, -8716, 24671.7, -8728.3, 24709.8,
      -8772.3, 24774.3, -8854.4, 24900, -8974.6, 24930.6, -9033.7, 24988.3, -9072.2, 24999.2,
      -9162.5, 25048.7, -9203.2, 25052.1, -9243.2, 25033.6, -9333.4, 25057.5, -9384.8, 25094.5,
      -9456.4, 25163.9, -9572.7, 25198.2, -9627.9, 25236.9, -9656.3, 25239.1, -9699.8, 25208.7,
      -9737.7, 25383.4, -9805.7, 25488.5, -9806.6, 25532.8, -9856, 25629.4, -9882.3, 25701.4,
      -9930.1, 25739.8, -10039.2, 25760.9, -10077.4, 25749.3, -10202.8, 25801.8, -10224.1, 25794.8,
      -10241.2, 25816.5, -10243.9, 25847.2, -10260.1, 25849.2, -10279.1, 25880.7, -10321.1, 25905.1,
      -10335.8, 25905.6, -10403.2, 25977.7, -10476, 26000, -13500, 26000,
    ],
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
    mask: [
      -4500, 13000, 8939.6, 13000, 8822.4, 13034, 8719.3, 13106.8, 8599.6, 13271.7, 8599.9, 13273.1,
      8604.9, 13278.6, 8607.7, 13285.6, 8607.7, 13293.6, 8604.9, 13300.6, 8600.1, 13306, 8593.3,
      13309.5, 8584.8, 13310.2, 8579.3, 13308.7, 8577.3, 13309.2, 8373.9, 13711, 7991.8, 14925.3,
      7709.8, 15383.9, 7638.8, 15380.2, 7620.9, 15391.4, 7589.9, 15424.5, 7563.4, 15501.5, 7556.1,
      15514, 7547, 15523.9, 7488.8, 15572.4, 7475.4, 15588, 7396.9, 15710.5, 7318, 15802.9, 7305,
      15812.6, 7289.8, 15821.4, 7244.3, 15836.4, 7141.3, 15873.9, 7127.5, 15875.4, 7112.5, 15874.9,
      7071.3, 15862.4, 7067.8, 15863.7, 7050.3, 15858.1, 7047.9, 15859.8, 7042.9, 15871.8, 7038.8,
      15875.4, 7035, 15876.6, 7028.5, 15875.9, 7019.3, 15872.1, 7013.8, 15866.6, 7012.3, 15866.1,
      7009.6, 15867.8, 7007.1, 15876.3, 7005.1, 15880, 7002, 15882.9, 6997.5, 15884.6, 6992.5,
      15884.4, 6978.8, 15880.4, 6975.3, 15878.4, 6971.8, 15874.4, 6970.3, 15873.9, 6961.8, 15878.9,
      6955.3, 15879.4, 6952.3, 15878.6, 6947.8, 15876.1, 6943.4, 15871.5, 6929.1, 15847.5, 6926.6,
      15840.5, 6922.4, 15836.5, 6920.6, 15833.5, 6919.6, 15829.8, 6919.9, 15825.3, 6921.6, 15821,
      6925.4, 15816.5, 6924.8, 15813.6, 6622.7, 15705.9, 6576.7, 15678.1, 6568.1, 15658.5, 6482.1,
      15621.5, 6445.7, 15574.3, 6381.6, 15564.5, 6251.6, 15612.1, 6229.8, 15649.8, 6213.5, 15796.1,
      6075.9, 16201.2, 5717.5, 16819.3, 5874.4, 17505.2, 5869.9, 17524.1, 5793.4, 17572.5, 5692.1,
      17575.3, 5620.7, 17597.7, 5592.8, 17625.4, 5125, 17834.3, 4822.3, 17959.6, 4727.7, 17900.3,
      4631.2, 17773.5, 4608, 17766.5, 4586.3, 17772.5, 4511.5, 17719, 4502.7, 17723.5, 4494.2,
      17724.2, 4489.2, 17723, 4480.7, 17717.7, 4455.5, 17732.7, 4371.6, 17703.7, 4309.9, 17730,
      4270, 17722.7, 4205, 17780.6, 4074.9, 17840.8, 4036.7, 17849.5, 3972.5, 17911.4, 3960.3,
      18004.7, 3967.5, 18126.6, 3922.3, 18183.5, 3877.7, 18205, 3833.5, 18253.8, 3749.5, 18318.7,
      3692.4, 18375.9, 3639.4, 18410.8, 3590.5, 18384.1, 3545, 18381.1, 3520.7, 18392, 3482.3,
      18371.6, 3481, 18371.8, 3476, 18376.3, 3471, 18378.6, 3465.5, 18379.6, 3464.1, 18380.7,
      3462.8, 18388.1, 3439.6, 18417.2, 3419.5, 18476.8, 3384.1, 18497.4, 3253.8, 18541.1, 3141.2,
      18591.1, 3101.7, 18617.1, 3058.9, 18677.9, 3007.8, 18772.3, 2998.4, 18819.3, 3011.4, 18865.4,
      2962.1, 18965.4, 2983.9, 19018.2, 2981.7, 19037.2, 2945.1, 19048.5, 2852.5, 19103.8, 2834,
      19132.7, 2800.4, 19145.2, 2777.7, 19178.8, 2733.5, 19196.6, 2710.4, 19253.7, 2669.6, 19295.3,
      2684.2, 19333.2, 2673.4, 19386.8, 2657, 19420.2, 2627.1, 19440.9, 2593.1, 19450.8, 2643.7,
      19543.7, 2655.4, 19584.3, 2758.9, 19738.8, 2575.8, 20123.9, 1108.7, 21295.5, 955.4, 21337.6,
      767.3, 21334.2, 735, 21324.8, 699.6, 21329.2, 661.7, 21302.2, 649.1, 21301.3, 439.1, 21381,
      -79.8, 21321.6, -206, 21340.9, -273.9, 21313.4, -350.8, 21266.5, -415.4, 21248.1, -594,
      21260.3, -639, 21274.8, -748.5, 21287.3, -2078.2, 20811.3, -2251.6, 20759.9, -2255.8, 20707.3,
      -2360.8, 20643.4, -2381, 20533, -2489.3, 20476.5, -2618.9, 20527.5, -2736.1, 20630.3, -2843,
      20835.2, -2893, 20853.9, -2944, 21004.1, -2994.2, 21057.3, -3032.9, 21085.7, -3111.3, 21213.9,
      -3175.4, 21269.8, -3335.5, 21309.9, -3385.2, 21330.2, -3423.5, 21357.1, -3475.3, 21409.2,
      -3488.5, 21448.3, -3598.5, 21537.5, -3665.2, 21560, -3750, 21575.1, -3981, 21696.6, -3997.5,
      21699.9, -4173.1, 21664.5, -4274.2, 21729.8, -4348.5, 21797.3, -4380.1, 21816.3, -4407.9,
      21851.4, -4407.9, 21872.8, -4500, 22007.1,
    ],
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
    // runbook's critic, issue #3, step 1), the edge bends out round it: the mask united with the
    // road's centreline outside it, buffered by half its class width + 12 m (as Via San Venerio's
    // and the Cerreto's bends), then simplified to 5 m again. One round only, by the user's choice:
    // the 29 loops the critic finds on that mask within 150 m (+0.11 km²). The loops those bends
    // cross (Marina di Carrara's streets, Viale Galileo Galilei, Via Battilana) stay cut, as do the
    // loops reaching more than 150 m out (Via Moneta 805 m, Via Monteverde 790 m, Lerici's tracks up
    // to 629 m). Two thin rectangles hold the bends over x −15000 (the SP28 at Zanego and three
    // tracks) and x −4600 (Via Nuova di Fontia).
    mask: [
      -15000, -15000, -10314.5, -15000, -9503.4, -13870.3, -9303.7, -13967.7, -9163.4, -14013.2,
      -8993.3, -14039.4, -8845.7, -14038.4, -8676, -14009.9, -8528.9, -13959.9, -8374.8, -13877.9,
      -8246.2, -13780.5, -8108.5, -13639.7, -8013.3, -13497.4, -7987.9, -13538.9, -7969.5, -13539.4,
      -7931.9, -13426.4, -7937.1, -13415.9, -7969.6, -13397.6, -7938.6, -13326.8, -7915.2, -13337.4,
      -7900.1, -13329.6, -7889.7, -13289.3, -7916.1, -13275.3, -7902.5, -13244.1, -7884.4, -13250,
      -7872.4, -13242.1, -7859.6, -13202, -7862.9, -13190.7, -7876.5, -13184.4, -7866.4, -13161.3,
      -7814.6, -13178.4, -7799.1, -13169.4, -7801.1, -13153.7, -7844.5, -13111.2, -7755.4, -12928.9,
      -7669.7, -12962.1, -7653.9, -12953.2, -7590.1, -12758.1, -7596.8, -12746, -7627.3, -12734.2,
      -7625, -12716.1, -7641.8, -12705.7, -7634.2, -12690.8, -7620.1, -12694.5, -7609.9, -12686.5,
      -7603.7, -12665.2, -7615.1, -12653.1, -7523.5, -12473.2, -7507.2, -12471.9, -7492.7, -12458.3,
      -7464.3, -12415.8, -7400.4, -12352.9, -7398.4, -12338.1, -7381.4, -12321, -7363.6, -12333.4,
      -7345.1, -12329.9, -7285.1, -12238.8, -7257.9, -12221.3, -7166.8, -12120.9, -7173.9, -12089.5,
      -7238.5, -12055.1, -7255.3, -12058, -7273.5, -12083.8, -7314.5, -12062.4, -7257.9, -11951.2,
      -7198.3, -11960, -7167.5, -11916.9, -7170.6, -11901.8, -7217.4, -11871.5, -7192.7, -11823,
      -7033.1, -11745.6, -7009.2, -11750.3, -6974.2, -11735.8, -6969.5, -11720.4, -6981.1, -11709.4,
      -6904.2, -11656, -6741.4, -11500.4, -6727.6, -11509.5, -6713.8, -11505.6, -6687.8, -11468.5,
      -6690.9, -11452.1, -6644.9, -11408.2, -6614.4, -11408.5, -6608.7, -11395.1, -6617.9, -11382.3,
      -6227.2, -11008.9, -6119.9, -10968.3, -6030.4, -10923.1, -5945.9, -10869.1, -5862.7, -10802.9,
      -5728.5, -10659.5, -5699.5, -10663.2, -5668.2, -10653.6, -5647.9, -10610.2, -5676, -10583.8,
      -5617.8, -10478.9, -5504.5, -10393.2, -5386.2, -10273.2, -5313.7, -10177.4, -5260.9, -10088.3,
      -5040.3, -9982, -4955.9, -9927.8, -4906.9, -9936.8, -4823.5, -9912.2, -4819.9, -9896.3,
      -4827.8, -9879.9, -4867.5, -9858.7, -4735.3, -9717.3, -4666.8, -9615.6, -4600, -9478.9, -4600,
      -9254.7, -4553.5, -9286.1, -4536, -9280.2, -4529.8, -9266, -4583, -9196.3, -4600, -9186.3,
      -4600, -6100, -15000, -6100, -15000, -10810.5, -15064.4, -10864.6, -15052.9, -10881.9, -15000,
      -10915.3, -15000, -11454.2, -15027.3, -11479.4, -15051.3, -11541.9, -15029.4, -11560.8,
      -15000, -11564.9, -15057.6, -11607.4, -15109.6, -11604.1, -15122.1, -11618.9, -15115.5,
      -11631.7, -15056.3, -11667.8, -15000, -11670.8,
    ],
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
    // - one round of bends round the 13 drivable loops the runbook's critic (issue #3, step 1)
    //   found leaving across the border and coming back within 150 m of it, all farm tracks: each
    //   loop's stretch beyond the simplified border, buffered by half its class's width + 12 m,
    //   and the pocket between it and the border filled, so the tracks drive whole (the coast's
    //   rule, #21, the user's choice on issue #25); the loops these bends cross, and the longer
    //   ones (the SP39's past Brattello, the SP108's at Cirone, tracks up to 809 m out), stay cut.
    // The union is closed (dilated, then eroded, by 3 m, mitred), clipped to the rectangle and
    // simplified to 0.5 m: 487 vertices, 130.38 km², 0.13 km² of them Emilia's.
    mask: [
      -28800, 26000, -10476, 26000, -10506.1, 26013.4, -10562.8, 26066.8, -10629.1, 26094.3,
      -10665.8, 26124.7, -10664.1, 26129.9, -10663.7, 26134.4, -10664.5, 26139.4, -10666.1, 26143.6,
      -10669, 26147.7, -10672.4, 26150.8, -10681.8, 26154.6, -10664.7, 26206.9, -10659.5, 26257.2,
      -10662.1, 26278.2, -10685.6, 26289.4, -10688.4, 26336.4, -10669.8, 26364.5, -10680.7, 26417.4,
      -10737.2, 26433.4, -10747.5, 26445.5, -10790.2, 26498.9, -10806, 26539.3, -10842.5, 26570.3,
      -10882.2, 26658.1, -10961.7, 26709.6, -10979, 26737.8, -11020.9, 26750.2, -11041.2, 26778,
      -11106.1, 26820.6, -11136.3, 26879.4, -11214.6, 26941.9, -11119.6, 27035.3, -11128.4, 27159.9,
      -11102, 27318.4, -11148.9, 27428.2, -11118.3, 27487.1, -11056.8, 27573.8, -11052.3, 27570.6,
      -11047.6, 27568.6, -11042.6, 27567.9, -11037.6, 27568.4, -11032.9, 27570.1, -11028.7, 27572.9,
      -11025.3, 27576.6, -11022.9, 27581.1, -11021.7, 27586, -11021.6, 27590.5, -11022.7, 27595.4,
      -11024.7, 27599.5, -11027.6, 27603.1, -11031.5, 27606.2, -11040.8, 27609.3, -11024, 27762.1,
      -10647.3, 28300.8, -10500.8, 28419.6, -10496, 28511.8, -10479.1, 28562.1, -10425.7, 28625.4,
      -10372.9, 28633.2, -10311, 28697.5, -10189.3, 28870.4, -10184, 28940, -10232.8, 29116.3,
      -10219.6, 29310.5, -10178, 29350.3, -9847.7, 29779, -9854.8, 29865.1, -9828.1, 29945.3,
      -9816.7, 30008.5, -10069.4, 30293.9, -10001.5, 30551.3, -10125.1, 30773.7, -10122.6, 30778.9,
      -10121.6, 30784.4, -10122.1, 30789.9, -10124.2, 30795.5, -10127.6, 30799.9, -10132, 30803.3,
      -10137.2, 30805.4, -10143.1, 30806, -10155.7, 30828.8, -10262.6, 31067.7, -10313.7, 31214,
      -10335, 31321.4, -10498.5, 31441.5, -10567, 31544.5, -10723.5, 31690.3, -10864.8, 31601.9,
      -11015.3, 31457.1, -11176.5, 31528.4, -11291.5, 31504.6, -11295.1, 31511, -11300.6, 31514.5,
      -11325.7, 31520.5, -11376.4, 31534.3, -11398.5, 31541.3, -11416.2, 31543.5, -11435.4, 31539.3,
      -11439.9, 31537.4, -11454.4, 31526, -11464.2, 31516.6, -11472.3, 31511.2, -11474.8, 31508.1,
      -11476.8, 31503.4, -11487.6, 31505.1, -11489, 31512.7, -11493, 31517.8, -11514.2, 31528.7,
      -11526.5, 31536.2, -11544.9, 31542.8, -11564.6, 31544, -11577.8, 31542.1, -11587, 31536.9,
      -11597.5, 31537.2, -11615.3, 31539.8, -11636.5, 31534.7, -11666, 31521.1, -11695.1, 31511.6,
      -11700.6, 31508.4, -11713.5, 31517.4, -11725.9, 31523.2, -11760.9, 31551.6, -11789.2, 31561.4,
      -11795.3, 31561.5, -11831.9, 31552.4, -11834.4, 31557.6, -11837.1, 31560.5, -11847.6, 31568.9,
      -11853, 31571, -11895.7, 31568.7, -11919.3, 31572, -11951.7, 31569.6, -11958.1, 31572.1,
      -11968.7, 31580.5, -11975.1, 31586.8, -11989.1, 31605.7, -12007.3, 31617.5, -12012, 31619.4,
      -12034.6, 31623.8, -12045.6, 31623.2, -12051.3, 31621.2, -12063.4, 31638.5, -12279.5, 31773.9,
      -12277.6, 31780.5, -12278.9, 31786.9, -12294.2, 31808.2, -12329.2, 31883.9, -12343.1, 31922.1,
      -12352.9, 31940.4, -12361.3, 31951.7, -12374, 31962.1, -12382, 31965.4, -12385.9, 31965.8,
      -12389.8, 31965.1, -12393.3, 31963.3, -12396.8, 31960, -12496.2, 32027, -12494.6, 32030.7,
      -12494, 32034.6, -12494.6, 32038.6, -12496.3, 32042.1, -12524.5, 32070.8, -12542, 32097.5,
      -12586.5, 32139.3, -12596.3, 32143.1, -12601.5, 32142.7, -12605.9, 32140.8, -12690.3, 32258,
      -12684.7, 32283.8, -12678.2, 32284.3, -12673.5, 32286.6, -12670, 32290.6, -12666.6, 32298,
      -12653.2, 32342.8, -12635.9, 32378, -12633.4, 32387.1, -12634.3, 32398.5, -12635.9, 32402.6,
      -12642.2, 32410.9, -12658.6, 32421.5, -12667.2, 32430.9, -12704.5, 32505.7, -12707.4, 32508.4,
      -12710.9, 32510.1, -12714.8, 32510.8, -12718.9, 32510.4, -12726.9, 32537.1, -12722.3, 32539.7,
      -12719.6, 32542.6, -12717.9, 32546.2, -12717.3, 32550.1, -12723.2, 32582, -12724.9, 32596.4,
      -12723.3, 32620, -12724.3, 32629, -12725.3, 32632.8, -12728.8, 32638.8, -12732.9, 32642.1,
      -12737.3, 32643.8, -12733.4, 32673, -12754.5, 32738.8, -12750.3, 32741.4, -12746.9, 32745.4,
      -12741.6, 32761.7, -12739, 32777.6, -12742.5, 32798.8, -12762.6, 32847.6, -12773.5, 32889.9,
      -12781.7, 32907.3, -12805.8, 32940.1, -12834, 32983.7, -12846.4, 33011.8, -12849, 33022.2,
      -12846.9, 33045.1, -12842.7, 33056.4, -12818.5, 33090.1, -12803.3, 33114.3, -12789.5, 33140.5,
      -12782, 33158.3, -12766.7, 33211.8, -12760.8, 33218.9, -12758.1, 33220.4, -12754.9, 33221,
      -12741.2, 33218.9, -12736.9, 33219, -12725.4, 33223.3, -12720.8, 33226.4, -12718.4, 33229.8,
      -12714.2, 33238.5, -12707.9, 33267.5, -12707.8, 33272.8, -12709.7, 33278, -12698.4, 33285.7,
      -12635.1, 33341.3, -12635.1, 33393.2, -12713.5, 33554.7, -12699.9, 33606.2, -12744.6, 33640.8,
      -13086, 33630.6, -13223.4, 33591.1, -13256.1, 33599.2, -13232.6, 33775, -13258.7, 33843.1,
      -13370.1, 33904.5, -13491.5, 33925, -13646.7, 33918.9, -13734, 33926.2, -13784.2, 33975.5,
      -13904.6, 33982.2, -14055, 34071.9, -14391, 34117.6, -14470.2, 34103.1, -14703.9, 34146.5,
      -14922.7, 34170.3, -15025.9, 34129.6, -15061.1, 34105.2, -15092, 34047.7, -15120.8, 34031.5,
      -15316.1, 34006.4, -15336.6, 34048.5, -15387.4, 34085.1, -15488, 34116.1, -15530.5, 34155.7,
      -15542.3, 34180.9, -15623.5, 34269.5, -15708.2, 34307.2, -15765.1, 34318.5, -15878, 34381.7,
      -16014.8, 34421.7, -16068.2, 34414, -16072, 34420.4, -16053.4, 34432.1, -16051, 34436.2,
      -16050.3, 34439.6, -16050.6, 34443.1, -16052.7, 34447.7, -16039.8, 34456.7, -16033.8, 34447.3,
      -16031, 34445.3, -16026.5, 34444.1, -16020.7, 34445.1, -16011.3, 34450.5, -15994.5, 34453,
      -15989.6, 34456.2, -15987.2, 34460.2, -15986.4, 34464.9, -15987.4, 34471.8, -15977.5, 34474.2,
      -15972.8, 34477.7, -15971, 34480.8, -15970.1, 34485.4, -15972.3, 34494, -15975, 34497.8,
      -15979.4, 34500.7, -15980.2, 34506.9, -15982.1, 34511, -15985.2, 34514.4, -15989.1, 34516.8,
      -15995, 34518, -16002.3, 34516.1, -16028.9, 34498.5, -16051.2, 34487.1, -16063.1, 34477.9,
      -16089.7, 34460.6, -16093.7, 34471.3, -16097, 34474.6, -16100.2, 34476, -16106, 34476.2,
      -16121, 34471.5, -16126.3, 34474, -16131, 34474.2, -16139.2, 34471.1, -16143.3, 34466.9,
      -16144.6, 34463.6, -16144.8, 34460, -16142.5, 34452.5, -16145.9, 34449.5, -16149, 34444.8,
      -16173.4, 34446.2, -16179.2, 34451, -16182.7, 34452.6, -16194.8, 34453.9, -16200, 34456,
      -16205.5, 34456.6, -16212.5, 34455.2, -16221, 34455.3, -16224.4, 34454.2, -16227.3, 34452.2,
      -16229.5, 34449.5, -16231.8, 34442.5, -16236.6, 34446, -16380.1, 34507.4, -16492, 34533.8,
      -16615.1, 34503.8, -16687.2, 34496.2, -16901.3, 34375.2, -17159.1, 34201.4, -17485.5, 34138,
      -17589.9, 34075.6, -17609.7, 33997.6, -17701.3, 34050.8, -17790.7, 34056.7, -17874.7, 34078.5,
      -17994.6, 34214.7, -18087, 34284.2, -18236.3, 34349.5, -18262.2, 34383.5, -18302.7, 34402.1,
      -18355.3, 34493.4, -18383.5, 34523.5, -18422.1, 34519.7, -18450.2, 34492.8, -18565.6, 34461.4,
      -18637, 34420, -18647.2, 34366.5, -18727.2, 34350.2, -19033.2, 34259.2, -19097.2, 34275.3,
      -19225.2, 34232, -19298.7, 34255.3, -19382.4, 34215.6, -19577.2, 34177.8, -19671, 34191.7,
      -19757.5, 34178, -19885.6, 34195.7, -19898.9, 34207.3, -20014.4, 34186.4, -20286.3, 34195.7,
      -20393.3, 34145.5, -20564, 34159.5, -20648.6, 34169.3, -20789.2, 34210.8, -20859, 34206,
      -20921.7, 34230.3, -20995.8, 34224.6, -21088.6, 34251.6, -21220.4, 34365.6, -21270.4, 34383.5,
      -21404.2, 34384.3, -21703.5, 34283, -21771.8, 34245.8, -21839, 34271.8, -22044.8, 34288.7,
      -22255.2, 34187.7, -22467.8, 34139.8, -22517, 34138, -22718.6, 34079.2, -22931, 34071.4,
      -23192.1, 34105.8, -23193.4, 34112.9, -23197.4, 34118.1, -23219.6, 34127.6, -23266.5, 34134.4,
      -23270.9, 34134.2, -23289.3, 34130.4, -23294.6, 34126.5, -23297.8, 34119.7, -23340.3, 34125.3,
      -23380.6, 34123.1, -23382.7, 34129.1, -23387.3, 34133.8, -23409.4, 34140.4, -23443.5, 34161.2,
      -23502.8, 34183.7, -23552.6, 34204.3, -23567.4, 34214.8, -23582.4, 34224.3, -23587.6, 34225.3,
      -23595.2, 34224.2, -23598.8, 34223.1, -23602, 34221, -23608.9, 34214.8, -23611.3, 34211.2,
      -23615.8, 34197.3, -23619.8, 34170.1, -23622.8, 34165.7, -23627.2, 34162.7, -23663.8, 34151.3,
      -23684.6, 34138.6, -23693.6, 34134.7, -23701.5, 34132.8, -23711.4, 34132.6, -23720.6, 34133.6,
      -23754.2, 34141.6, -23773.7, 34143, -23789.7, 34142.3, -23804.4, 34139.8, -23816, 34133.7,
      -23832.1, 34117.6, -23840.9, 34112.8, -23853.6, 34110, -23864.2, 34103.4, -23874.7, 34092.5,
      -23876.3, 34087.5, -23876.3, 34082.5, -23907.3, 34074.7, -23911.3, 34081, -23917, 34084.3,
      -23925.8, 34085.2, -23938.1, 34088.2, -23952.4, 34087.4, -23986.8, 34081.6, -24027.9, 34070.4,
      -24091, 34061, -24176.9, 34026.4, -24188.5, 34020.6, -24197.1, 34013.3, -24199.5, 34010.1,
      -24201.2, 34005.1, -24201.2, 34000, -24344.6, 33963.6, -24346.2, 33967.2, -24348.7, 33970.3,
      -24362.2, 33977.1, -24369, 33982, -24384.9, 33998.3, -24395.6, 34005.5, -24409.6, 34011.4,
      -24424.6, 34013.7, -24442, 34014.3, -24462.8, 34012.3, -24479.7, 34008.1, -24490.3, 34004.2,
      -24500.9, 33997.7, -24508.8, 33991.4, -24517, 33981.5, -24526.2, 33966.8, -24537.1, 33943,
      -24546.3, 33919.4, -24546.6, 33912.4, -24823.1, 33842.2, -25126, 33303.5, -25020.4, 32751.4,
      -25021.5, 32727.9, -25044.7, 32715.4, -25064.3, 32650.9, -25041.3, 32264, -25054.4, 32199.4,
      -25632.5, 32104.5, -25848.7, 31922.8, -26390.3, 31437.9, -27254.2, 30486.4, -27773.5, 29461.4,
      -28356.2, 28611.9, -28800, 28133.5,
    ],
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
    [{ key: "cesena", title: "Cesena", rects: [[-2000, -2000, 2000, 2000]] }],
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

/** Where `fetch-lig` writes a part's Regione Liguria sources (NC5, the DTM's crops, the land use), from the repository root (issue #12). */
export const ligDir = (part: Pick<Part, "key">): string => `data/raw/lig/${part.key}`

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
