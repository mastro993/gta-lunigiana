import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, Vector3 } from "three"

import { pointInRing } from "../../sim/collide.ts"
import { coarseHeightAt } from "../../sim/map/coarse.ts"
import { boreAt, groundZ } from "../../sim/map/ground.ts"
import { crownOf, heightOf, MAP, type MouthEntry, treesIn } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, isResidentAt } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { initialWeather } from "../../sim/sky/weather.ts"
import { AHEAD } from "../bore-ahead.ts"
import { topOf } from "../buildings/recipes.ts"
import { terrainResident, terrainY, yOf } from "../ground.ts"
import { SR445, tunnelAt } from "../mouths/__tests__/tunnels.ts"
import { VIEW_HEIGHTS, viewAxes } from "../pipeline.ts"
import { CUT_UNIFORMS } from "../see-through.ts"
import { SeeThrough, sight } from "../sightline.ts"
import { SkyHost } from "../sky/host.ts"
import { residentAround, vectorsAround } from "../testing.ts"
import { siteAt, type TreeSite } from "../tree-species.ts"
import { inCrown } from "../trees.ts"
import { stepByStep } from "./sight-checks.ts"

const HOME = viewAxes(0).back
const spawn = MAP.spawns.player
/** How far from the spawn the tests look, m, and the tiles they hold round it (the sight lines run 500 m past it). */
const LOOK = 1500,
  HOLD = LOOK + 500
// Far along a sight line the terrain comes from the coarse grid where no tile is in memory: here every one round the
// spawn is.
residentAround([spawn], HOLD)
const hidden = (from: Vector3) => sight(from, HOME).hidden

/** Three space at map (x, y), `over` m above the terrain. */
const at = (x: number, y: number, over: number) => new Vector3(x, terrainY(x, y) + over, -y)

/** The first building near the spawn at least 6 m to its ridge, and the point on the ground 2 m past its far wall from the home camera. */
const behindHouse = (() => {
  // Away from the camera on the ground: −back, flattened.
  const away = { x: -HOME.x, y: HOME.z },
    n = Math.hypot(away.x, away.y)
  let found: Vector3 | undefined
  buildingsIn(spawn.x - 80, spawn.y - 80, spawn.x + 80, spawn.y + 80, (_i, b) => {
    if (found !== undefined || b.holes !== undefined) return
    let cx = 0,
      cy = 0
    const corners = b.outer.length / 2
    for (let k = 0; k < b.outer.length; k += 2) {
      cx += b.outer[k]! / corners
      cy += b.outer[k + 1]! / corners
    }
    if (!pointInRing(cx, cy, b.outer) || topOf(b) - terrainY(cx, cy) < 6) return
    // Walk away from the camera until out of the walls, then 2 m on.
    let s = 0
    while (pointInRing(cx + (away.x / n) * s, cy + (away.y / n) * s, b.outer)) s += 0.25
    const x = cx + (away.x / n) * (s + 2),
      y = cy + (away.y / n) * (s + 2)
    let inside = false
    buildingsIn(x, y, x, y, (_j, other) => (inside ||= pointInRing(x, y, other.outer)))
    if (!inside) found = at(x, y, 0.4)
  })
  if (found === undefined) throw new Error("no house near the spawn")
  return found
})()

/** Half the cut's radius in a car (`AHEAD` × 9 m): how far past a tunnel's mouth ahead the cut stands. */
const AHEAD_M = AHEAD * 9
const OPEN = at(spawn.x, spawn.y, 0.4),
  BEHIND = behindHouse

test("a person standing just behind a house, as the home camera sees it, is hidden", () => {
  assert.ok(hidden(behindHouse))
})

test("the player at the spawn, in the street, is not hidden", () => {
  assert.equal(hidden(at(spawn.x, spawn.y, 0.4)), false)
  assert.equal(hidden(at(spawn.x, spawn.y, 1.6)), false)
})

/**
 * The first living chestnut near the spawn with a broad, low crown (12 m tall at most, 3.5 m across or more) whose spot
 * `fits`: from its trunk, 1.5 m up (a head under the crown), the home camera's line, 30° up, climbs through the crown. As
 * `inCrown` takes it: (x, y, size, seed).
 */
const chestnut = (fits: (x: number, y: number) => boolean = () => true) => {
  // Gathered first: `siteAt` reads the trees round each (its edge), and a visit must not query again.
  const near: Array<readonly [number, number, number, number]> = []
  treesIn(spawn.x - 300, spawn.y - 300, spawn.x + 300, spawn.y + 300, (x, y, size, id) => {
    near.push([x, y, size, 3 * id])
  })
  const tree = near.find(([x, y, size, seed]) => {
    if (heightOf(size) > 12 || crownOf(size) < 3.5) return false
    const { kind, snag } = siteAt(x, y, seed)
    return kind === "chestnut" && !snag && fits(x, y)
  })
  if (tree === undefined) throw new Error("no such chestnut near the spawn")
  return tree
}
/** 08:00 in Rome on `day` `month` 2027. */
const on = (month: number, day: number) =>
  utcFromRome(daysFromCivil(2027, month, day) * DAY + 8 * 3600)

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

test("the cut sees through the crowns the sky host's day has bare, from the first frame on: under a chestnut the player is hidden in July and in sight in January", () => {
  // As main.ts wires them: DrawSky hands the sky host the game time before the cut follows the player, and the host
  // draws after both.
  const sky = new SkyHost(new Group(), { reduced: () => false }),
    cut = new SeeThrough(
      { yaw: 0, texelsPerMetre: 8, view: { y: 270 } },
      () => true,
      () => sky.season,
    )
  // A chestnut whose crown alone hides a person 1.7 m tall under it: in July the sight line from their feet or their head
  // meets something, in January neither does (`sight`, the season handed in).
  const [july, january] = [seasonOn(on(7, 15)), seasonOn(on(1, 15))],
    lines = (x: number, y: number) => [at(x, y, 0.4), at(x, y, 1.6)]
  const [x, y] = chestnut(
      (x, y) =>
        lines(x, y).some((p) => sight(p, HOME, july).hidden) &&
        lines(x, y).every((p) => !sight(p, HOME, january).hidden),
    ),
    feet = at(x, y, 0)
  const frame = (t: number, now: number) => {
    sky.sky(t, 1, initialWeather(t, 1), now, 0.04, 0)
    cut.follow(feet.x, feet.y, feet.z, 1.7, now)
    return cut.open
  }
  assert.deepEqual([frame(on(7, 15), 1), frame(on(1, 15), 2), frame(on(7, 16), 3)], [1, 0, 1])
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

/** The first road point within `LOOK` of the spawn, with no building within 60 m, that a hill hides from the home camera, 20–150 m off along the sight line. */
const UNDER_HILL = (() => {
  for (const road of vectorsAround([spawn], LOOK).roads.items)
    for (let k = 0; k + 1 < road.pts.length; k += 10) {
      const x = road.pts[k]!,
        y = road.pts[k + 1]!
      if (Math.hypot(x - spawn.x, y - spawn.y) > LOOK) continue
      const { hidden, ground } = sight(at(x, y, 0.4), HOME)
      let near = 0
      buildingsIn(x - 60, y - 60, x + 60, y + 60, () => near++)
      if (hidden && ground >= 20 && ground <= 150 && near === 0) return { x, y, ground }
    }
  throw new Error("no road under a hill")
})()

test("a hill hiding the player: the sight line says how far off it meets the terrain; a house hides with no terrain", () => {
  const { x, y, ground } = UNDER_HILL
  // It meets the terrain within the march's 2 m step of where the line passes under it.
  const p = at(x, y, 0.4),
    under = (t: number) => terrainY(p.x + HOME.x * t, -(p.z + HOME.z * t)) > p.y + HOME.y * t
  assert.ok(under(ground) && !under(ground - 2), `meets it at ${String(ground)} m`)
  assert.equal(sight(behindHouse, HOME).ground, Number.POSITIVE_INFINITY)
})

test("the cut takes the ground from 2 m short of where the hill meets the lower sight line, along the view from the body's middle, and keeps it while shutting", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 8, view: { y: 270 } }, () => true)
  const { x, y } = UNDER_HILL,
    p = at(x, y, 0)
  cut.follow(p.x, p.y, p.z, 1.7, 1)
  const low = sight(at(x, y, 0.4), HOME).ground + (0.4 - 0.85) * HOME.y,
    high = sight(at(x, y, 1.6), HOME).ground + (1.6 - 0.85) * HOME.y
  assert.ok(
    Math.abs(CUT_UNIFORMS.uCutGround.value - (Math.min(low, high) - 2)) < 1e-9,
    String(CUT_UNIFORMS.uCutGround.value),
  )
  const held = CUT_UNIFORMS.uCutGround.value
  cut.follow(OPEN.x, OPEN.y - 0.4, OPEN.z, 1.7, 1.2)
  assert.equal(cut.open, 1, "held open")
  assert.equal(CUT_UNIFORMS.uCutGround.value, held, "the ground cut stays while the cut is held")
  // Behind a house no terrain is cut.
  cut.follow(BEHIND.x, BEHIND.y - 0.4, BEHIND.z, 1.7, 2)
  assert.ok(CUT_UNIFORMS.uCutGround.value >= 1e6)
})

test("the cut eases open over 0.2 s while the player is hidden, holds 0.4 s, then eases shut", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 16, view: { y: 540 } }, () => false)
  const follow = (p: Vector3, now: number) => cut.follow(p.x, p.y - 0.4, p.z, 1.7, now)
  follow(BEHIND, 10)
  assert.equal(cut.open, 0, "nothing has eased yet")
  follow(BEHIND, 10.1)
  assert.ok(Math.abs(cut.open - 0.5) < 1e-9, `half open after 0.1 s: ${cut.open}`)
  follow(BEHIND, 10.3)
  assert.equal(cut.open, 1)
  assert.equal(CUT_UNIFORMS.uCutRadius.value, 6.75, "a fifth of the 33.75 m the view shows on foot")
  assert.equal(CUT_UNIFORMS.uCutFeet.value, BEHIND.y - 0.4)
  assert.equal(CUT_UNIFORMS.uCutCentre.value.y, BEHIND.y - 0.4 + 0.85)
  // In the open: held for 0.4 s after it was last hidden, then shut over 0.2 s.
  follow(OPEN, 10.6)
  assert.equal(cut.open, 1, "still held")
  follow(OPEN, 10.75)
  assert.ok(Math.abs(cut.open - 0.25) < 1e-9, `easing shut: ${String(cut.open)}`)
  follow(OPEN, 11.2)
  assert.equal(cut.open, 0)
  assert.equal(CUT_UNIFORMS.uCutRadius.value, 0)
})

// Regression (PR #51 review): sim time going back (a restored state) left the last hidden time ahead of `now`, holding the cut open.
test("when sim time goes back, the cut forgets when the player was last hidden", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 8, view: { y: 270 } }, () => false)
  cut.follow(BEHIND.x, BEHIND.y - 0.4, BEHIND.z, 1.7, 100)
  cut.follow(BEHIND.x, BEHIND.y - 0.4, BEHIND.z, 1.7, 100.3)
  assert.equal(cut.open, 1)
  // Back to 50 s, in the open: shut within 0.2 s, not held until 100.7 s.
  cut.follow(OPEN.x, OPEN.y - 0.4, OPEN.z, 1.7, 50)
  cut.follow(OPEN.x, OPEN.y - 0.4, OPEN.z, 1.7, 50.25)
  assert.equal(cut.open, 0)
})

test("under reduced motion the cut opens and shuts at once; with no player it shuts", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 12, view: { y: 540 } }, () => true)
  cut.follow(BEHIND.x, BEHIND.y - 0.4, BEHIND.z, 1.7, 5)
  assert.equal(cut.open, 1)
  assert.equal(CUT_UNIFORMS.uCutRadius.value, 9, "a fifth of the 45 m the view shows in a car")
  cut.shut()
  assert.equal(CUT_UNIFORMS.uCutRadius.value, 0)
})

test("the cut's radius is 6.75 m on foot, 9 m in a car and 10.8 m above 16 m/s, in a picture of any height", () => {
  // The pictures of 1280 × 720, 1366 × 768, 2560 × 1440 and 1920 × 1080 windows.
  for (const texels of [360, 384, 480, 540])
    VIEW_HEIGHTS.forEach((height, k) => {
      const cut = new SeeThrough(
        { yaw: 0, texelsPerMetre: texels / height, view: { y: texels } },
        () => true,
      )
      cut.follow(BEHIND.x, BEHIND.y - 0.4, BEHIND.z, 1.7, 5)
      const radius = CUT_UNIFORMS.uCutRadius.value
      assert.ok(
        Math.abs(radius - [10.8, 9, 6.75][k]!) < 1e-9,
        `${radius} m, ${texels} texels tall, ${height} m`,
      )
      cut.shut()
    })
})

/**
 * The SR445's tunnel by Groppoli, its tiles read when first asked: the way out of its east mouth,
 * the ground `d` m out of it along that way (in the bore where negative), the yaw that puts the
 * camera behind a car heading in, as the driving view does, and whether the cut's rule over a
 * bore's floor (see-through.ts) takes the point `over` m above that ground.
 */
const groppoli = () => {
  residentAround([SR445], 300)
  const [, id] = tunnelAt(SR445)
  const [west, east] = MAP.derived.mouths
    .filter((m) => m.road === id)
    .sort((a, b) => a.x - b.x) as [MouthEntry, MouthEntry]
  // Out from mouth to mouth: the road bends a few degrees in the tunnel's first 20 m, and the rest is straight.
  const way = Math.hypot(east.x - west.x, east.y - west.y),
    [ox, oy] = [(east.x - west.x) / way, (east.y - west.y) / way]
  const out = (d: number) => {
    const x = east.x + ox * d,
      y = east.y + oy * d
    return { x, y, z: d < 0 ? boreAt(x, y, east.z)!.floor : groundZ(x, y, east.z) }
  }
  const gone = (d: number, over: number) => {
    const { x, y, z } = out(d),
      p = new Vector3(x, yOf(z + over), -y),
      floor = CUT_UNIFORMS.uCutFloor.value,
      along = CUT_UNIFORMS.uCutAlong.value,
      a = along.x * p.x + along.y * p.z
    return (
      a >= along.z && a <= along.w && floor.x * p.x + floor.y * p.y + floor.z * p.z + floor.w > 0
    )
  }
  return { out, gone, behind: Math.atan2(oy, ox) - Math.atan2(-HOME.z, HOME.x) }
}

/** How far the cut's centre stands from map (x, y), m. */
const offCentre = ({ x, y }: { readonly x: number; readonly y: number }) =>
  Math.hypot(CUT_UNIFORMS.uCutCentre.value.x - x, -CUT_UNIFORMS.uCutCentre.value.z - y)

test("heading into a road tunnel, in sight, the cut opens over its bore past its mouth: everything over its floor between its mouths goes, near or far, its road and its approach stay; heading out it shuts", () => {
  // Up the approach to the east mouth at 10 m/s, in a car, the camera behind it.
  const { out, gone, behind } = groppoli()
  const cut = new SeeThrough({ yaw: behind, texelsPerMetre: 6, view: { y: 270 } }, () => true),
    drive = (d: number, now: number) => {
      const { x, y, z } = out(d)
      cut.follow(x, yOf(z), -y, 1.5, now)
    }
  drive(21, 1)
  drive(20, 1.1)
  assert.equal(cut.open, 1, "open with the player in sight")
  assert.ok(offCentre(out(-AHEAD_M)) < 1, "half a radius past the mouth")
  assert.equal(CUT_UNIFORMS.uCutGround.value, 1e6, "no ground cut by depth")
  assert.ok(gone(-10, 1), "a car's roof 10 m in")
  assert.ok(gone(-10, 30), "the hill over it")
  assert.ok(gone(-60, 1), "far in, past the cut's reach")
  assert.equal(gone(-10, 0.3), false, "its road and its walls' stubs")
  assert.equal(gone(3, 1), false, "the approach 3 m out of the mouth")
  // Heading back out: no tunnel ahead, the player in sight, shut once HOLD has passed.
  drive(21, 1.2)
  assert.equal(cut.open, 1, "held")
  drive(22, 2)
  assert.equal(cut.open, 0)
})

// Regression (PR #267 review): the cut slid from the player to the mouth as it opened, and took
// 0.75 s of the two seconds before a car went in.
test("a shut cut opens over a road tunnel ahead at once, past its mouth: it slides only while open", () => {
  // Up the SR445's east approach at 16 m/s, 60 frames a second, the camera behind the car.
  const { out, behind } = groppoli()
  const cut = new SeeThrough({ yaw: behind, texelsPerMetre: 6, view: { y: 270 } }, () => false)
  let opened: number | undefined
  for (let i = 0; i < 90 && cut.open < 1; i++) {
    const { x, y, z } = out(45 - (16 * i) / 60)
    cut.follow(x, yOf(z), -y, 1.5, 1 + i / 60)
    if (cut.open === 0) continue
    opened ??= i
    assert.ok(
      offCentre(out(-AHEAD_M)) < 1,
      `${i - opened} frames open: half a radius past the mouth`,
    )
  }
  assert.equal(cut.open, 1, "open before the mouth")
})

// Regression (PR #267 review): out of the bore, a player the world hid stood out of the cut while it stood past the mouth.
test("heading into a road tunnel while the world hides the player, the cut stands round them and cuts the ground as anywhere, its bore's floor where it reaches; in the bore it stands past them", () => {
  // From the home seat, trees and the hill by the east mouth hide the approach 10 m out.
  const { out, gone } = groppoli()
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 6, view: { y: 270 } }, () => true),
    drive = (d: number, now: number) => {
      const { x, y, z } = out(d)
      cut.follow(x, yOf(z), -y, 1.5, now)
    }
  drive(11, 1)
  drive(10, 1.1)
  assert.equal(cut.open, 1)
  assert.ok(offCentre(out(10)) < 1e-6, "round the player")
  assert.ok(gone(-10, 30), "the hill over the bore")
  assert.ok(gone(-1, 1), "a car's roof just in, within the cut")
  drive(-4, 1.5)
  assert.ok(offCentre(out(-4 - AHEAD_M)) < 1, "in the bore, half a radius past the player")
  assert.equal(CUT_UNIFORMS.uCutGround.value, 1e6, "no ground cut by depth in the bore")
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
