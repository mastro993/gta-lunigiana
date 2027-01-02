import assert from "node:assert/strict"
import { test } from "node:test"

import type { Vector3 } from "three"

import { coarseHeightAt } from "../../sim/map/coarse.ts"
import { type Building, heightOf, MAP, treesIn } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, isResidentAt } from "../../sim/map/tiles.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { terrainResident, terrainY, yOf } from "../ground.ts"
import { SR445 } from "../mouths/__tests__/tunnels.ts"
import { viewAxes } from "../pipeline.ts"
import { housesOn, sight } from "../sightline.ts"
import { residentAround } from "../testing.ts"
import type { TreeSite } from "../tree-species.ts"
import { inCrown } from "../trees.ts"
import { at, behindHouse, chestnut, HOLD, HOME, on, UNDER_HILL } from "./hidden-places.ts"
import { stepByStep } from "./sight-checks.ts"

const spawn = MAP.spawns.player
const hidden = (from: Vector3) => sight(from, HOME).hidden

test("a person standing just behind a house, as the home camera sees it, is hidden", () => {
  assert.ok(hidden(behindHouse))
})

test("the houses on a sight line are those that hide its start: the one a person stands behind, and none from the street", () => {
  const met: Array<Building> = []
  housesOn(behindHouse, HOME, (b) => void met.push(b))
  assert.ok(met.length > 0)
  housesOn(at(spawn.x, spawn.y, 0.4), HOME, () => assert.fail("in the open"))
})

test("the player at the spawn, in the street, is not hidden", () => {
  assert.equal(hidden(at(spawn.x, spawn.y, 0.4)), false)
  assert.equal(hidden(at(spawn.x, spawn.y, 1.6)), false)
})

test("a person under a chestnut's crown is hidden by it", () => {
  // One whose crown hides a person 1.5 m up at its trunk from the home camera in leaf, and out of
  // leaf (its twigs hide nothing: the sight line takes the season the world wears) leaves them in
  // sight: with no crown in the sight lines, or one in January, none would, and `chestnut` throws.
  const january = seasonOn(on(1, 15)),
    tree = chestnut((x, y) => hidden(at(x, y, 1.5)) && !sight(at(x, y, 1.5), HOME, january).hidden),
    [x, y, size] = tree
  // With it and the trees round it felled, nothing hides them.
  const felled = new Set<number>()
  treesIn(x - 120, y - 120, x + 120, y + 120, (_x, _y, _size, id) => void felled.add(id))
  assert.ok(!sight(at(x, y, 1.5), HOME, undefined, undefined, felled).hidden)
  // Over its trunk, somewhere in its top half (it may lean 4°).
  assert.ok(
    Array.from({ length: 20 }, (_, k) => terrainY(x, y) + (0.5 + k / 40) * heightOf(size)).some(
      (h) => inCrown(...tree)(x, y, h),
    ),
  )
  assert.equal(inCrown(...tree)(x + 10, y, terrainY(x, y) + 4), false)
})

test("a point under the ground is hidden by the terrain", () => {
  assert.ok(hidden(at(spawn.x, spawn.y, -3)))
})

test("a sight line, its buildings and trees looked up once, meets what a look round each of its steps does: in the street, behind houses, in the woods, in leaf and bare, whichever way the view looks", () => {
  const met = { open: 0, hill: 0, other: 0 }
  for (let k = 0; k < 60; k++) {
    // A spiral out to 460 m from the spawn, a new way to look each time.
    const x = spawn.x + 60 * Math.sqrt(k) * Math.cos(2.4 * k),
      y = spawn.y + 60 * Math.sqrt(k) * Math.sin(2.4 * k),
      from = at(x, y, k % 2 === 0 ? 0.4 : 1.6),
      back = viewAxes(1.1 * k).back,
      season = [undefined, seasonOn(on(1, 15)), seasonOn(on(11, 8))][k % 3],
      seen = sight(from, back, season)
    assert.deepEqual(seen, stepByStep(from, back, season), `from (${x}, ${y})`)
    met[seen.ground < Number.POSITIVE_INFINITY ? "hill" : seen.hidden ? "other" : "open"]++
  }
  assert.ok(Math.min(met.open, met.hill, met.other) >= 3, JSON.stringify(met))
})

/** Sarzana's and Aulla's middles, a wood by Monzone, the SR445's tunnel by Groppoli, and the seam of the tiles west and east of x = 0. */
const PLACES = {
  Sarzana: { x: -13599, y: -5397 },
  Aulla: { x: -12975, y: 5867 },
  Groppoli: SR445,
  seam: { x: 0, y: 500 },
}

// What the lines keep from one frame to the next never tells: through
// a season's turn, a turn of the view, a jump to another town, a seat in a train and a tile gone and back.
test("a sight line that keeps what the lines before it read meets what one that keeps nothing does, as the day, the view, the place, the height and the tiles in memory change between them", () => {
  const sites = new Map<number, TreeSite>(),
    days = [on(1, 15), on(7, 15), on(11, 8)].map(seasonOn)
  let k = 0,
    hidden = 0
  const look = ({ x, y }: { readonly x: number; readonly y: number }) => {
    for (let n = 0; n < 6; n++, k++) {
      const from = at(x + 23 * Math.cos(k), y + 23 * Math.sin(k), [0.4, 1.6, 3.4][k % 3]!),
        back = viewAxes(0.9 * k).back,
        season = days[(k >> 1) % 3],
        seen = sight(from, back, season, sites)
      assert.deepEqual(seen, stepByStep(from, back, season), `line ${k} from ${from.toArray()}`)
      if (seen.hidden) hidden++
    }
  }
  for (const place of [PLACES.Sarzana, PLACES.Aulla, PLACES.Groppoli, PLACES.Sarzana]) {
    residentAround([place], 600)
    look(place)
  }
  // By the seam, the tile 800 m south goes and comes back: the lines' far ends stand on the coarse grid meanwhile.
  residentAround([PLACES.seam], 600)
  look(PLACES.seam)
  dropTile("0_-1")
  look(PLACES.seam)
  residentAround([{ x: 100, y: -100 }], 50)
  look(PLACES.seam)
  assert.ok(hidden > 5 && hidden < k - 5, `${hidden} of ${k} hidden`)
})

test("a hill hiding the player: the sight line says how far off it meets the terrain; a house hides with no terrain", () => {
  const { x, y, ground } = UNDER_HILL
  // It meets the terrain within the march's 2 m step of where the line passes under it.
  const p = at(x, y, 0.4),
    under = (t: number) => terrainY(p.x + HOME.x * t, -(p.z + HOME.z * t)) > p.y + HOME.y * t
  assert.ok(under(ground) && !under(ground - 2), `meets it at ${String(ground)} m`)
  assert.equal(sight(behindHouse, HOME).ground, Number.POSITIVE_INFINITY)
})

test("past the tiles in memory a sight line reads the coarse grid's terrain, and never a tile that is out", () => {
  // From 200 m (along the line) short of where the line from the spawn toward the home camera leaves the spawn's tile, with
  // every tile out but that one: the buildings and crowns looked for over its first 100 m, and the trees round those crowns'
  // trees, stand on that tile (in play the host keeps every tile within 600 m), the last 300 m of the 500 m line lie on tiles
  // that are out.
  const dx = HOME.x,
    dy = -HOME.z,
    tile = { i: Math.floor(spawn.x / 2000), j: Math.floor(spawn.y / 2000) }
  const exit = Math.min(
    ...[
      dx > 0 ? (2000 * (tile.i + 1) - spawn.x) / dx : (2000 * tile.i - spawn.x) / dx,
      dy > 0 ? (2000 * (tile.j + 1) - spawn.y) / dy : (2000 * tile.j - spawn.y) / dy,
    ].filter((t) => t > 0),
  )
  const x = spawn.x + dx * (exit - 200),
    y = spawn.y + dy * (exit - 200),
    from = at(x, y, 0.4)
  const end = { x: x + dx * 500, y: y + dy * 500 }
  assert.notDeepEqual(
    [Math.floor(end.x / 2000), Math.floor(end.y / 2000)],
    [tile.i, tile.j],
    "the line ends in another tile",
  )
  setTileSource(undefined)
  try {
    for (const { i, j } of MAP.tiles) if (i !== tile.i || j !== tile.j) dropTile(`${i}_${j}`)
    assert.equal(isResidentAt(end.x, end.y), false)
    // The terrain sampled as the sight line samples it: exact on the tile in memory, the coarse grid's past it.
    let ground = Number.POSITIVE_INFINITY
    for (let t = 1; t <= 500 && ground === Number.POSITIVE_INFINITY; t += 2) {
      const px = x + dx * t,
        py = y + dy * t
      // A cell on the tile's last row or column reads the next tile's nodes too: exact only where all four are in.
      const h = terrainResident(px, py) ? terrainY(px, py) : yOf(coarseHeightAt(px, py))
      if (h > from.y + HOME.y * t) ground = t
    }
    assert.equal(sight(from, HOME).ground, ground)
  } finally {
    setTileSource(tileFromDisk)
    residentAround([spawn], HOLD)
  }
})
