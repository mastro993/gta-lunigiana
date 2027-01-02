import assert from "node:assert/strict"
import { test } from "node:test"

import { coverAt } from "../../sim/map/cover.ts"
import { FLAT_GROUND } from "../../sim/map/ground-model.ts"
import { facingAt, terrainZ } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { ASPECT } from "../../sim/sky/leaves.ts"
import { ROCK_NORMAL_Y } from "../../sim/sky/local.ts"
import { chunkCells, chunkOf, chunkRect } from "../chunks.ts"
import { COVER_LOOK, type CoverLook, PAINTS } from "../cover-look.ts"
import { linear } from "../geometry.ts"
import { bare, codeOf } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { CELL, SIDES, strays } from "../sky/border.ts"
import { type Floor, litterOf } from "../sky/season.ts"
import { cellSlope, shade, terrainChunk } from "../terrain.ts"
import { residentAround } from "../testing.ts"
import { faceColours } from "./face-colours.ts"

/** Monzone station, and Gragnola's square. */
const STATION = { x: -493.8, y: 436.9 },
  GRAGNOLA = { x: -1751.2, y: 3360.4 }

// Regression: the patches counted from the box's south-west corner, so when Fivizzano grew it 2400 m west (600 cells) a third
// of the ground round Monzone station took the other colour of its cover.
test("the ground's colour patches and stripes count from the region's anchor, never the box's corner, so a part that grows the box repaints none of it", () => {
  residentAround([STATION], 300)
  // The chunks over the 128 m square round the station, the pitch west of it with them.
  const keys = new Set(
    [-64, 64].flatMap((dx) => [-64, 64].map((dy) => chunkOf(STATION.x + dx, STATION.y + dy))),
  )
  const { faces, patched, striped, wrong } = faceColours(keys)
  assert.ok(
    patched > 500 && striped > 200,
    `${patched} faces in their cover's variant patches and ${striped} striped, of ${faces}`,
  )
  assert.equal(
    wrong,
    0,
    `${wrong} of ${faces} faces in another colour than their cell's from the anchor`,
  )
})

test("an olive grove's chunk draws its terraces' bare strips where its cells' heights and slopes say", () => {
  // The olive grove nearest Gragnola on a 20 m grid, found by geometry.
  residentAround([GRAGNOLA], 600)
  let at: { readonly x: number; readonly y: number } | undefined
  for (let r = 0; r <= 500 && at === undefined; r += 20)
    for (let dx = -r; dx <= r && at === undefined; dx += 20)
      for (let dy = -r; dy <= r && at === undefined; dy += 20)
        if (
          Math.max(Math.abs(dx), Math.abs(dy)) === r &&
          coverAt(GRAGNOLA.x + dx, GRAGNOLA.y + dy) === "olive"
        )
          at = { x: GRAGNOLA.x + dx, y: GRAGNOLA.y + dy }
  assert.ok(at !== undefined, "an olive grove within 500 m of Gragnola")
  const { grove, bare, wrong } = faceColours([chunkOf(at.x, at.y)])
  assert.ok(grove > 200, `${grove} faces of olive grove`)
  assert.ok(bare > 0.05 * grove && bare < 0.5 * grove, `${bare} of ${grove} bare`)
  assert.equal(wrong, 0)
})

test("each face of the terrain mesh faces as the sim's facingAt says over it, so the snow it draws on north faces is where the tyres lose grip", () => {
  residentAround([STATION], 300)
  const g = terrainChunk(chunkOf(STATION.x, STATION.y)),
    position = g.getAttribute("position"),
    normal = g.getAttribute("normal")
  let checked = 0,
    worst = 0
  for (let v = 0; v < position.count; v += 3) {
    // The triangle's centroid, in map (x east, y north), and its face normal in three space (z is south).
    const x = (position.getX(v) + position.getX(v + 1) + position.getX(v + 2)) / 3,
      y = -(position.getZ(v) + position.getZ(v + 1) + position.getZ(v + 2)) / 3
    const face = facingAt(x, y, terrainZ(x, y))
    if (face === FLAT_GROUND) continue // a road or a platform covers it there
    worst = Math.max(
      worst,
      Math.abs(face.north + normal.getZ(v)),
      Math.abs(face.up - normal.getY(v)),
    )
    checked++
  }
  assert.ok(checked > 1500, `${checked} faces of bare terrain`)
  assert.ok(worst < 1e-6, `a face normal ${worst} off the sim's (float32)`)
})

test("out of leaf a broadleaf wood's floor shows its leaf litter: only the woods change colour, only to the litter or their undergrowth, each cell at its phase height; only paving is marked paved", () => {
  // The chunk nearest Monzone station along a line east of it most of whose cells stand in a broadleaf wood: found by its
  // cells, not by its middle nor the wood's edge, as the chunks' squares count from the map's west edge, which moves as
  // parts join (their cells' colours count from the anchor), so a chunk's middle can fall on a sliver of wood.
  residentAround([STATION], 600)
  const { cell } = MAP.heightmap
  const wooded = (at: number) => {
    const { minX, minY, maxX, maxY } = chunkRect(chunkOf(at, STATION.y))
    let woods = 0,
      cells = 0
    for (let py = minY + cell / 2; py < maxY; py += cell)
      for (let px = minX + cell / 2; px < maxX; px += cell) {
        cells++
        if (coverAt(px, py) === "forest") woods++
      }
    return woods > cells / 2
  }
  let x = STATION.x
  while (!wooded(x)) x = chunkRect(chunkOf(x, STATION.y)).maxX
  const chunk = terrainChunk(chunkOf(x, STATION.y)),
    at = chunk.getAttribute("position"),
    floor = chunk.getAttribute("litter")
  const turns = { litter: 0, undergrowth: 0, stays: 0, paved: 0 }
  for (let v = 0; v < floor.count; v += 3) {
    // Its floor is the one whose phase height lies nearest the ground's (the floors stand 10 km apart).
    const value = floor.getX(v),
      off = (kind: Floor) => Math.abs(value - litterOf(kind, terrainZ(x, STATION.y))),
      kind = (Object.keys(turns) as Array<Floor>).reduce((a, b) => (off(b) < off(a) ? b : a))
    // A face's middle, back from three space (x, height, −y).
    const cover = coverAt(
      (at.getX(v) + at.getX(v + 1) + at.getX(v + 2)) / 3,
      -(at.getZ(v) + at.getZ(v + 1) + at.getZ(v + 2)) / 3,
    )
    const look: CoverLook = COVER_LOOK[cover]
    assert.ok(kind !== "paved" || look.paved === true, `a face of ${cover} paved`)
    assert.ok(
      (kind !== "litter" && kind !== "undergrowth") || cover === "forest" || cover === "mixed",
      `a face of ${cover} out of leaf`,
    )
    // The floor's season is judged at its phase height above the sea, not at its render y (200 m lower).
    assert.ok(off(kind) < 100 + ASPECT, `${off(kind)} m from the ground's height`)
    turns[kind]++
  }
  assert.ok(turns.litter > 500 && turns.undergrowth > 100, JSON.stringify(turns))
  assert.ok(turns.paved > 0, "a paved face")
  // A cell's phase height is worked out as a tree's, from its own cell's slope: its height, ASPECT more facing full
  // north, as much less facing south.
  const flat = cellSlope(0, 0, 0, 0)
  assert.equal(flat.phase, flat.z)
  assert.ok(
    Math.abs(cellSlope(0, 0, -cell, -cell).phase - cellSlope(0, 0, -cell, -cell).z - ASPECT) < 1e-9,
  )
  assert.ok(
    Math.abs(cellSlope(-cell, -cell, 0, 0).phase - cellSlope(-cell, -cell, 0, 0).z + ASPECT) < 1e-9,
  )
})

test("an olive grove's ground is dry grass, bare in a 2.5 m strip along a terrace's edge every 3 m of rise: none on the flat", () => {
  const { olive } = COVER_LOOK
  assert.equal(bare(shade(olive, 0, 0, 301.5, 0.3)), PALETTE.grassDry) // mid-terrace
  assert.equal(bare(shade(olive, 0, 0, 303.2, 0.3)), PALETTE.dirtTrack) // 0.67 m off the 303 m edge
  assert.equal(bare(shade(olive, 0, 0, 303, 0)), PALETTE.grassDry) // on the flat
  // Cells on a 30% slope at heights spread evenly over the terraces: the strip takes 0.3 × 2.5 / 3.
  let strips = 0
  for (let k = 0; k < 1000; k++)
    if (bare(shade(olive, k, 0, 300 + (3 * k) / 1000, 0.3)) === PALETTE.dirtTrack) strips++
  assert.ok(Math.abs(strips - 250) <= 2, `${strips} bare cells of 1000`)
})

test("a beach is dry sand, and wet under 0.2 m a.s.l. (the user's choice); the sea's floor shows wet sand where a shore cell stands dry", () => {
  const { sand, sea } = COVER_LOOK
  for (const [z, hex] of [
    [2.1, PALETTE.sand],
    [0.79, PALETTE.sand],
    [0.21, PALETTE.sand],
    [0.19, PALETTE.sandWet],
    [0, PALETTE.sandWet],
    [-0.4, PALETTE.sandWet],
  ] as const)
    for (const [i, j] of [
      [0, 0],
      [7, 3],
      [40, 91],
    ] as const)
      assert.equal(bare(shade(sand, i, j, z, 0.02)), hex, `sand at ${z} m, cell ${i},${j}`)
  assert.equal(bare(shade(sea, 3, 5, 0.4, 0)), PALETTE.sandWet)
})

test("each cell's vertices carry what is painted across its edges and corners, the next chunks' cells too, so a border is ragged alike from both sides and no seam shows; stripes, terraces and bare rock keep their edges", () => {
  // The chunks round the station and the pitch by it, and those round a vineyard by Gragnola's square with its groves.
  const spots = [STATION, GRAGNOLA, { x: -1690, y: 3730 }, { x: -1560, y: 3800 }]
  residentAround(spots, 300)
  assert.equal(CELL, MAP.heightmap.cell)
  const built = new Map<number, ReturnType<typeof terrainChunk>>()
  const chunkAt = (key: number) => {
    let g = built.get(key)
    if (g === undefined) built.set(key, (g = terrainChunk(key)))
    return g
  }
  /** The chunk of cell (i, j) and its first vertex there. */
  const at = (i: number, j: number) => {
    const { x0, y0, cell } = MAP.heightmap,
      key = chunkOf(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell),
      { i0, j0, i1 } = chunkCells(key)
    return { g: chunkAt(key), v: 6 * ((j - j0) * (i1 - i0) + i - i0) }
  }
  const coverOf = (i: number, j: number) => {
    const { x0, y0, cell } = MAP.heightmap
    return coverAt(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)
  }
  /** Cell (i, j)'s corner nodes from its south-west, in the order its six vertices take, which the shader finds the cell by (`BORDER`). */
  const ORDER = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ] as const
  const seen = { across: 0, seam: 0, rock: 0, kept: 0, alike: 0 }
  for (const { x, y } of spots) {
    const { i0, j0, i1, j1 } = chunkCells(chunkOf(x, y))
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const own = at(i, j),
          cover = coverOf(i, j),
          place = own.g.getAttribute("position")
        ORDER.forEach(([di, dj], k) => {
          const { x0, y0, cell } = MAP.heightmap
          if (
            place.getX(own.v + k) !== Math.fround(x0 + (i + di) * cell) ||
            -place.getZ(own.v + k) !== Math.fround(y0 + (j + dj) * cell)
          )
            assert.fail(`vertex ${k} of cell ${i}, ${j}`)
        })
        SIDES.forEach(([di, dj], side) => {
          const to = at(i + di, j + dj),
            next = coverOf(i + di, j + dj),
            name = side < 4 ? "edges" : "corners"
          // Each triangle's three vertices agree; bare rock takes nothing.
          for (const t of [0, 1]) {
            const painted = own.g.getAttribute(name).getComponent(own.v + 3 * t, side & 3)
            for (const k of [1, 2])
              assert.equal(
                own.g.getAttribute(name).getComponent(own.v + 3 * t + k, side & 3),
                painted,
              )
            const steep = own.g.getAttribute("normal").getY(own.v + 3 * t) < ROCK_NORMAL_Y
            if (steep) {
              seen.rock++
              assert.equal(painted, 0, "bare rock drawn as its cover")
              continue
            }
            if (painted === 0) {
              // Straight only between like looks, or where a triangle touching this cell over there is bare rock.
              const rock = [0, 3].some(
                (u) =>
                  ORDER.slice(u, u + 3).filter(
                    ([x, y]) => x + di >= 0 && x + di <= 1 && y + dj >= 0 && y + dj <= 1,
                  ).length >= (side < 4 ? 2 : 1) &&
                  to.g.getAttribute("normal").getY(to.v + u) < ROCK_NORMAL_Y,
              )
              if (strays(cover, next) && !rock) {
                seen.alike++
                const mine = own.g.getAttribute("color"),
                  theirs = to.g.getAttribute("color"),
                  u = [0, 3].find(
                    (k) => to.g.getAttribute("normal").getY(to.v + k) >= ROCK_NORMAL_Y,
                  )!
                if (mine.getX(own.v + 3 * t) !== theirs.getX(to.v + u))
                  assert.fail(`${cover} meets ${next} straight at cell ${i}, ${j}, side ${side}`)
              }
              continue
            }
            seen.across++
            if (to.g !== own.g) seen.seam++
            assert.ok(strays(cover, next), `${cover} to ${next}`)
            // The paint is what the cell there shows on a triangle that is not bare rock.
            const { hex, floor } = PAINTS[painted - 1]!,
              shown = [0, 3].find(
                (u) => to.g.getAttribute("normal").getY(to.v + u) >= ROCK_NORMAL_Y,
              )
            assert.ok(shown !== undefined, "painted from a cell of bare rock")
            const c = to.g.getAttribute("color"),
              u = to.v + shown
            assert.deepEqual(
              [c.getX(u), c.getY(u), c.getZ(u)],
              linear(hex).map(Math.fround),
              `${next} beside ${cover}`,
            )
            assert.equal(to.g.getAttribute("code").getX(u), codeOf(hex))
            const look: CoverLook = COVER_LOOK[next]
            assert.equal(floor === "paved", look.paved === true)
            assert.equal(
              floor === "litter" || floor === "undergrowth",
              next === "forest" || next === "mixed",
            )
            // The cell there paints this one back, unless this one's touching triangle is rock.
            const back = SIDES.findIndex(([bi, bj]) => bi === -di && bj === -dj),
              theirs = to.g.getAttribute(name).getComponent(u, back & 3)
            if (own.g.getAttribute("normal").getY(own.v + 3 * (1 - t)) >= ROCK_NORMAL_Y)
              assert.ok(theirs > 0, `${next} shows no ${cover} across their border`)
          }
          if (!strays(cover, next)) seen.kept++
        })
      }
  }
  assert.ok(
    seen.across > 2000 && seen.seam > 50 && seen.rock > 50 && seen.kept > 2000 && seen.alike > 2000,
    JSON.stringify(seen),
  )
})
