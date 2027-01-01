import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Quaternion, Vector3 } from "three"

import { heightAt, treesIn } from "../../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../../sim/map/source.ts"
import { STEP_REACH } from "../../../sim/map/tiles.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { leavesOf, type Season, seasonOn, since } from "../../../sim/sky/leaves.ts"
import { windAt } from "../../../sim/sky/local.ts"
import { VIEW_REACH } from "../../../sim/view.ts"
import { drawnY, terrainY } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { AUTUMN as CROWNS, summerHex } from "../../sky/season.ts"
import { residentAround } from "../../testing.ts"
import { crownHex } from "../../tree-models.ts"
import { type TreeSeason, treeSeason } from "../../tree-species.ts"
import { LEAF_REACH, leafHex, leafRate, type LeafTree, Leaves, leafTrees } from "../leaves.ts"

/** Deep in a chestnut wood (423 m). */
const WOOD = { x: -1300, y: 8700 }
residentAround([WOOD], 400)

/** Noon (Rome time) `days` days after 1 January 2026. */
const noonOn = (days: number): number =>
  utcFromRome((daysFromCivil(2026, 1, 1) + days) * DAY + 12 * 3600)
/** Noon on `month`/`day` 2026. */
const noon = (month: number, day: number): number =>
  noonOn(daysFromCivil(2026, month, day) - daysFromCivil(2026, 1, 1))

/** The wood's first tree of each kind (marcescent oaks apart, as "oak dead"), and a snag ("snag"): its trunk, id and season. */
const sample = new Map<string, { x: number; y: number; id: number; season?: TreeSeason }>()
{
  // A tree's season reads its tile, so after the query.
  const all: Array<readonly [number, number, number]> = []
  treesIn(
    WOOD.x - 300,
    WOOD.y - 300,
    WOOD.x + 300,
    WOOD.y + 300,
    (x, y, _size, id) => void all.push([x, y, id]),
  )
  for (const [x, y, id] of all) {
    const season = treeSeason(x, y, id),
      label = season === undefined ? "snag" : season.kind + (season.marcescent ? " dead" : "")
    if (!sample.has(label)) sample.set(label, { x, y, id, ...(season && { season }) })
  }
}
const tree = (label: string): TreeSeason => {
  const found = sample.get(label)?.season
  assert.ok(found, `a ${label} in the wood`)
  return found
}

/** Each day of 2026 from `from` to `to` (days after 1 January): its season. */
const days = (from: number, to: number): Array<Season> =>
  Array.from({ length: to - from + 1 }, (_, k) => seasonOn(noonOn(from + k)))

test("a chestnut gives off its leaves from its colouring day to its fall, more as the fall nears, and none in summer; a hop-hornbeam where it stands 13 days later", () => {
  const chestnut = tree("chestnut"),
    { phase, draw } = chestnut
  const year = days(0, 364),
    rates = year.map((season) => leafRate(season, chestnut))
  const first = rates.findIndex((r) => r > 0),
    last = rates.findLastIndex((r) => r > 0)
  assert.ok(first > 0 && last > first)
  assert.ok(
    rates.slice(first, last + 1).every((r) => r > 0),
    "every day between",
  )
  // Its colouring day and its fall day, as the crown shows them.
  assert.ok(since(year[first]!.colour, phase, draw) >= 0)
  assert.ok(since(year[first - 1]!.colour, phase, draw) < 0)
  assert.equal(leavesOf(year[last]!, chestnut.kind, phase, draw, false), "leafy")
  assert.equal(leavesOf(year[last + 1]!, chestnut.kind, phase, draw, false), "bare")
  assert.ok(last - first > 15 && last - first < 30, `${last - first} days`)
  assert.ok(rates[last]! > 3 * rates[first]!, "more as the fall nears")
  for (let k = first; k < last; k++) assert.ok(rates[k + 1]! >= rates[k]!)
  // Summer: 1 June to 31 August.
  const summer = days(daysFromCivil(2026, 6, 1) - daysFromCivil(2026, 1, 1), 242)
  assert.ok(summer.every((season) => leafRate(season, chestnut) === 0))
  // The hop-hornbeam colours and drops its leaves 13 days after the others (sim/sky/leaves's `autumnLag`).
  const hornbeam = { ...chestnut, kind: "hornbeam" as const },
    later = year.map((season) => leafRate(season, hornbeam))
  assert.equal(
    later.findIndex((r) => r > 0),
    first + 13,
  )
  assert.equal(
    later.findLastIndex((r) => r > 0),
    last + 13,
  )
})

test("leaves shaken from a crown wear its colour of the day: its kind's own in summer, its autumn's from its own colouring day", () => {
  const chestnut = tree("chestnut"),
    summer = seasonOn(noon(7, 15)),
    kinds = ["chestnut", "oak", "hornbeam", "robinia", "alder"] as const
  const wear = kinds.map((kind) => leafHex(summer, { ...chestnut, kind }))
  assert.deepEqual(
    wear,
    kinds.map((kind) => summerHex(kind, crownHex("chestnut"))),
  )
  assert.equal(new Set(wear).size, kinds.length, "each kind its own")
  // The hop-hornbeam still green on the chestnut's colouring day, turned 13 days later.
  const turned = (kind: "chestnut" | "hornbeam") =>
    days(200, 364).findIndex((season) => leafHex(season, { ...chestnut, kind }) === CROWNS[kind])
  assert.equal(turned("hornbeam"), turned("chestnut") + 13)
})

test("a marcescent oak gives off a tenth as many of its dead leaves from its fall to its leaf-out, then none until it colours again", () => {
  const oak = tree("oak dead"),
    { kind, phase, draw } = oak
  // From 1 January 2026 to the end of 2026: its dead leaves of last autumn, its leaf-out, its colouring and fall.
  const year = days(0, 364),
    crowns = year.map((season) => leavesOf(season, kind, phase, draw, true)),
    rates = year.map((season) => leafRate(season, oak))
  const out = crowns.indexOf("leafy"),
    colour = rates.findIndex((r, k) => k > out && r > 0 && crowns[k] === "leafy"),
    fall = crowns.indexOf("dead", out)
  assert.ok(out > 0 && colour > out && fall > colour)
  const colouring = rates.slice(colour, fall),
    mean = colouring.reduce((a, b) => a + b, 0) / colouring.length
  for (let k = 0; k < out; k++) {
    assert.equal(crowns[k], "dead")
    assert.ok(Math.abs(rates[k]! / mean - 0.1) < 0.02, `${rates[k]! / mean} of the colouring's`)
  }
  assert.ok(
    rates.slice(out, colour).every((r) => r === 0),
    "none from its leaf-out to its colouring",
  )
  assert.ok(
    rates.slice(fall).every((r) => r > 0 && r < 0.2 * mean),
    "a tenth again from its fall",
  )
  // An oak that drops its leaves gives off none once it is bare.
  const bare = tree("oak"),
    after = rates.length - 1
  assert.equal(leavesOf(year[after]!, bare.kind, bare.phase, bare.draw, false), "bare")
  assert.equal(leafRate(year[after]!, bare), 0)
})

test("evergreens never give off leaves, and a snag has no crown", () => {
  const year = days(0, 364)
  for (const label of ["conifer", "pine"]) {
    const evergreen = tree(label)
    assert.ok(
      year.every((season) => leafRate(season, evergreen) === 0),
      label,
    )
  }
  const snag = sample.get("snag")
  assert.ok(snag)
  assert.equal(treeSeason(snag.x, snag.y, snag.id), undefined)
})

/** The autumn colours a falling leaf may wear: a falling kind's crown's (the alder's still green), or a marcescent oak's dead ones. */
const AUTUMN = new Set<number>([...Object.values(CROWNS), PALETTE.oakDead])

test("in early November the wood's broadleaf trees within 40 m give off leaves of their autumn colours, none farther", () => {
  const season = seasonOn(noon(11, 5)),
    seasons = new Map<number, TreeSeason | null>()
  const near = leafTrees(WOOD.x, WOOD.y, season, seasons)
  assert.ok(near.length > 20, `${near.length} trees`)
  for (const t of near) {
    assert.ok(Math.hypot(t.x - WOOD.x, t.y - WOOD.y) <= LEAF_REACH)
    assert.ok(AUTUMN.has(t.hex), `colour ${t.hex.toString(16)}`)
    assert.ok(t.rate > 0 && t.height > 0 && t.crown > 0)
  }
  // Trees that give off leaves stand just past 40 m too.
  const past: Array<readonly [number, number, number]> = []
  treesIn(WOOD.x - 50, WOOD.y - 50, WOOD.x + 50, WOOD.y + 50, (x, y, _size, id) => {
    const away = Math.hypot(x - WOOD.x, y - WOOD.y)
    if (away > LEAF_REACH && away <= LEAF_REACH + 10) past.push([x, y, id])
  })
  assert.ok(
    past.some(([x, y, id]) => {
      const tree = treeSeason(x, y, id)
      return tree !== undefined && leafRate(season, tree) > 0
    }),
  )
  // Moving on 200 m: the trees left behind are forgotten.
  const kept = seasons.size
  leafTrees(WOOD.x + 200, WOOD.y, season, seasons)
  leafTrees(WOOD.x, WOOD.y, season, seasons)
  assert.equal(seasons.size, kept)
  // In July, none.
  assert.equal(leafTrees(WOOD.x, WOOD.y, seasonOn(noon(7, 15)), new Map()).length, 0)
})

/** A seeded draw in [0, 1). */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}

/** Each leaf's place (three space) and size now. */
const leavesNow = (leaves: Leaves) => {
  const m = new Matrix4(),
    at = new Vector3(),
    turn = new Quaternion(),
    scale = new Vector3()
  return Array.from({ length: leaves.count }, (_, i) => {
    leaves.mesh.getMatrixAt(i, m)
    m.decompose(at, turn, scale)
    return { x: at.x, y: at.y, z: at.z, size: scale.x }
  })
}

/**
 * Plays `leaves` frame by frame from sim time `from` until all are gone. A leaf that keeps still
 * lies on the drawn ground (`near`: the tree's ground); returns those that lay, when the first lay
 * down and when the first went.
 */
const settle = (leaves: Leaves, near: number, from: number) => {
  let before = leavesNow(leaves),
    lay: number | undefined,
    went: number | undefined
  const lying: Array<{ x: number; z: number }> = []
  for (let now = from; now < from + 60 && leaves.count > 0; now += 0.05) {
    leaves.update(now)
    const leavesThen = leavesNow(leaves)
    if (leavesThen.length < before.length) went ??= now
    else
      leavesThen.forEach((leaf, i) => {
        const was = before[i]!
        if (leaf.x !== was.x || leaf.y !== was.y || leaf.z !== was.z) return
        const under = drawnY(leaf.x, -leaf.z, near)
        assert.ok(
          Math.abs(leaf.y - under) < 0.06,
          `${(leaf.y - under).toFixed(3)} m off the ground`,
        )
        lay ??= now
        lying.push(leaf)
      })
    before = leavesThen
  }
  assert.equal(leaves.count, 0, "each shrinks and goes")
  return { lying, lay, went }
}

test("a leaf flutters down from its tree's crown, drifting with the wind, lies on the ground under it for 3 s and shrinks away", () => {
  // A chestnut on the wood's steep slope.
  const ground = terrainY(WOOD.x, WOOD.y),
    chestnut: LeafTree = {
      x: WOOD.x,
      y: WOOD.y,
      ground,
      height: 14,
      crown: 4,
      hex: PALETTE.autumnBroadleaf,
      rate: 40,
    }
  for (const wind of [
    { x: 0, y: 0 },
    { x: 3, y: 0 },
  ]) {
    const leaves = new Leaves(seeded(7))
    leaves.emit([chestnut], wind, 0, WOOD)
    leaves.emit([chestnut], wind, 0.2, WOOD)
    leaves.update(0.2)
    const born = leavesNow(leaves)
    assert.ok(born.length >= 6, `${born.length} leaves`)
    for (const leaf of born) {
      assert.ok(Math.hypot(leaf.x - WOOD.x, -leaf.z - WOOD.y) < chestnut.crown + 1)
      assert.ok(leaf.y > ground + 0.5 * chestnut.height && leaf.y < ground + chestnut.height)
    }
    // Frame by frame until all are gone: the first goes no sooner than 3 s after the first lies down.
    const { lying, lay, went } = settle(leaves, ground, 0.25)
    assert.ok(lay !== undefined && went !== undefined && went - lay >= 2.9, `${went} − ${lay}`)
    // Downwind of the trunk in the wind, round it in a calm.
    const east = lying.reduce((sum, leaf) => sum + leaf.x - WOOD.x, 0) / lying.length
    if (wind.x === 0) assert.ok(Math.abs(east) < 2, `calm: ${east.toFixed(1)} m east`)
    else assert.ok(east > 5, `in the wind: ${east.toFixed(1)} m east`)
  }
})

test("a tree giving off none drops none, and the pool holds at most 128", () => {
  const leaves = new Leaves(seeded(3)),
    tree = {
      x: WOOD.x,
      y: WOOD.y,
      ground: terrainY(WOOD.x, WOOD.y),
      height: 10,
      crown: 3,
      hex: 0,
      rate: 0,
    }
  for (let f = 0; f <= 600; f++) leaves.emit([tree], { x: 5, y: 0 }, f / 60, WOOD)
  assert.equal(leaves.count, 0)
  for (let f = 0; f <= 600; f++)
    leaves.emit([{ ...tree, rate: 1000 }], { x: 0, y: 0 }, 10 + f / 60, WOOD)
  assert.equal(leaves.count, 128)
})

test("a crown meets the gusts that shake its leaves loose at the wind's pace, one every 40 m / U s: 10 s at 4 m/s, 2 s at 20 m/s", () => {
  // 100 leaves a second in a calm: 10 a frame of 0.1 s.
  const chestnut: LeafTree = {
    x: WOOD.x,
    y: WOOD.y,
    ground: terrainY(WOOD.x, WOOD.y),
    height: 14,
    crown: 4,
    hex: PALETTE.autumnBroadleaf,
    rate: 100,
  }
  for (const speed of [4, 20]) {
    const wind = { x: speed, y: 0 },
      leaves = new Leaves(seeded(5)),
      period = Math.round(400 / speed),
      born: Array<number> = []
    leaves.emit([], wind, 0, WOOD)
    for (let f = 1; f <= 2 * period; f++) {
      leaves.emit([chestnut], wind, f / 10, WOOD)
      born.push(leaves.count)
      // Room for the next frame's: all let go, carrying on from this frame.
      leaves.clear()
      leaves.emit([], wind, f / 10, WOOD)
    }
    // Each m/s adds a quarter of the calm's rate at a gust's peak.
    const fewest = Math.min(...born),
      most = Math.max(...born)
    assert.ok(most - fewest > 0.8 * 0.25 * speed * 10, `${speed} m/s: ${fewest}–${most} a frame`)
    for (let f = 0; f < period; f++)
      assert.ok(
        Math.abs(born[f + period]! - born[f]!) <= 1,
        `${speed} m/s, ${f / 10} s: ${born[f]} then ${born[f + period]} a period on`,
      )
  }
})

test("on the wood's slope with the wind blowing up it, each leaf flutters down from its crown at 0.8–1.4 m/s, never born lying, and lies on the ground where it comes down", () => {
  const ground = terrainY(WOOD.x, WOOD.y),
    gx = (terrainY(WOOD.x + 5, WOOD.y) - terrainY(WOOD.x - 5, WOOD.y)) / 10,
    gy = (terrainY(WOOD.x, WOOD.y + 5) - terrainY(WOOD.x, WOOD.y - 5)) / 10,
    slope = Math.hypot(gx, gy)
  assert.ok(slope > 0.3, `a slope of ${slope.toFixed(2)}`)
  const chestnut: LeafTree = {
    x: WOOD.x,
    y: WOOD.y,
    ground,
    height: 14,
    crown: 4,
    hex: PALETTE.autumnBroadleaf,
    rate: 40,
  }
  // The Rain regime's 5 m/s and the Windy regime's 11, up the slope.
  for (const speed of [5, 11]) {
    const wind = { x: (gx / slope) * speed, y: (gy / slope) * speed },
      leaves = new Leaves(seeded(11))
    leaves.emit([chestnut], wind, 0, WOOD)
    leaves.emit([chestnut], wind, 0.2, WOOD)
    leaves.update(0.25)
    const first = leavesNow(leaves)
    leaves.update(0.45)
    const then = leavesNow(leaves)
    assert.ok(first.length >= 6 && then.length === first.length, `${first.length} leaves`)
    first.forEach((leaf, i) => {
      assert.ok(leaf.y - drawnY(leaf.x, -leaf.z, ground) > 0.5, "in the air")
      const sinks = (leaf.y - then[i]!.y) / 0.2
      assert.ok(sinks > 0.75 && sinks < 1.45, `sinks at ${sinks.toFixed(2)} m/s`)
    })
    assert.ok(settle(leaves, ground, 0.5).lying.length > 0)
  }
})

test("a leaf the wind carries down a mountain's slope goes in the air out of view, and reads no ground outside the tiles in memory", () => {
  // The beech wood at (4200, -2400), 1,672 m, on 15 October in the Windy regime's targets (11 m/s
  // toward the south-west at the low ground, 2.4 times that up here): the slope falls downwind.
  const spot = { x: 4200, y: -2400 },
    windy = { wind: 11, windAngle: (5 * Math.PI) / 4 }
  // What the browser holds round a player there, and no more: a read of any other tile throws.
  residentAround([spot], STEP_REACH)
  setTileSource(undefined)
  try {
    const trees = leafTrees(spot.x, spot.y, seasonOn(noon(10, 15)), new Map()),
      wind = windAt(windy, heightAt(spot.x, spot.y)),
      leaves = new Leaves(seeded(7))
    assert.ok(trees.length > 10, `${trees.length} trees`)
    let most = 0,
      far = 0
    for (let f = 0; f <= 60 * 120; f++) {
      leaves.emit(trees, wind, f / 60, spot)
      leaves.update(f / 60)
      most = Math.max(most, leaves.count)
      if (f % 10 === 0)
        for (const leaf of leavesNow(leaves))
          far = Math.max(far, Math.hypot(leaf.x - spot.x, -leaf.z - spot.y))
    }
    assert.ok(most > 10, `${most} leaves at most`)
    assert.ok(far <= VIEW_REACH, `a leaf ${far.toFixed(0)} m from the player`)
  } finally {
    setTileSource(tileFromDisk)
  }
})
