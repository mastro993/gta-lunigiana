import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, type Vector3 } from "three"

import { boreAt, groundZ } from "../../sim/map/ground.ts"
import { MAP, type MouthEntry } from "../../sim/map/index.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { initialWeather } from "../../sim/sky/weather.ts"
import { ownerOf } from "../buildings/piece.ts"
import { yOf } from "../ground.ts"
import { SR445, tunnelAt } from "../mouths/__tests__/tunnels.ts"
import { VIEW_HEIGHTS } from "../pipeline.ts"
import { SeeThrough } from "../see-through-host.ts"
import { CUT_UNIFORMS } from "../see-through.ts"
import type { Shown } from "../shown.ts"
import { housesOn, sight } from "../sightline.ts"
import { SkyHost } from "../sky/host.ts"
import { residentAround } from "../testing.ts"
import { SECTION_UNIFORMS } from "../underground/section.ts"
import { at, behindHouse as BEHIND, chestnut, HOME, on, UNDER_HILL } from "./hidden-places.ts"

// What opens to keep the player in sight (src/render/see-through-host.ts): the see-through cut, and the earth section.
const spawn = MAP.spawns.player
const OPEN = at(spawn.x, spawn.y, 0.4)
/** A person with their feet at `feet`. */
const person = (feet: Vector3): Shown => ({
  x: feet.x,
  feet: feet.y,
  z: feet.z,
  height: 1.7,
  reach: 1.2,
})
/** A person whose shins are at `p`, 0.4 m up. */
const standing = (p: Vector3): Shown => ({ ...person(p), feet: p.y - 0.4 })

test("a house that hides the player goes whole, by its owner, eased, and is forgotten once it has come back; in the open none goes", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 16, view: { y: 540 } }, () => false),
    gone = () =>
      CUT_UNIFORMS.uCutHouses.value.filter(({ x }) => x !== 0).map(({ x, y }) => [x, y] as const),
    hiding = new Set<number>()
  housesOn(BEHIND, HOME, (b) => void hiding.add(ownerOf(b)))
  assert.ok(hiding.size > 0)
  cut.follow(standing(BEHIND), 10)
  cut.follow(standing(BEHIND), 10.1)
  const half = new Map(gone())
  for (const owner of hiding)
    assert.ok(Math.abs(half.get(owner)! - 0.5) < 1e-9, `${owner}: half gone`)
  cut.follow(standing(BEHIND), 10.3)
  for (const owner of hiding) assert.equal(new Map(gone()).get(owner), 1)
  cut.follow(standing(OPEN), 11)
  cut.follow(standing(OPEN), 11.3)
  assert.deepEqual(gone(), [])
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
    cut.follow(person(feet), now)
    return cut.open
  }
  assert.deepEqual([frame(on(7, 15), 1), frame(on(1, 15), 2), frame(on(7, 16), 3)], [1, 0, 1])
})

test("the cut takes the ground from 2 m short of where the hill meets the lower sight line, along the view from the body's middle, and keeps it while shutting", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 8, view: { y: 270 } }, () => true)
  const { x, y } = UNDER_HILL,
    p = at(x, y, 0)
  cut.follow(person(p), 1)
  const low = sight(at(x, y, 0.4), HOME).ground + (0.4 - 0.85) * HOME.y,
    high = sight(at(x, y, 1.6), HOME).ground + (1.6 - 0.85) * HOME.y
  assert.ok(
    Math.abs(CUT_UNIFORMS.uCutGround.value - (Math.min(low, high) - 2)) < 1e-9,
    String(CUT_UNIFORMS.uCutGround.value),
  )
  const held = CUT_UNIFORMS.uCutGround.value
  cut.follow(standing(OPEN), 1.2)
  assert.equal(cut.open, 1, "held open")
  assert.equal(CUT_UNIFORMS.uCutGround.value, held, "the ground cut stays while the cut is held")
  // Behind a house no terrain is cut.
  cut.follow(standing(BEHIND), 2)
  assert.ok(CUT_UNIFORMS.uCutGround.value >= 1e6)
})

test("the cut eases open over 0.2 s while the player is hidden, holds 0.4 s, then eases shut", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 16, view: { y: 540 } }, () => false)
  const follow = (p: Vector3, now: number) => cut.follow(standing(p), now)
  follow(BEHIND, 10)
  assert.equal(cut.open, 0, "nothing has eased yet")
  follow(BEHIND, 10.1)
  assert.ok(Math.abs(cut.open - 0.5) < 1e-9, `half open after 0.1 s: ${cut.open}`)
  follow(BEHIND, 10.3)
  assert.equal(cut.open, 1)
  assert.equal(CUT_UNIFORMS.uCutOpen.value, 1)
  assert.equal(CUT_UNIFORMS.uCutOn.value, true, "drawn in two passes")
  assert.equal(CUT_UNIFORMS.uCutFeet.value, BEHIND.y - 0.4)
  assert.equal(CUT_UNIFORMS.uCutCentre.value.y, BEHIND.y - 0.4 + 0.85)
  // In the open: held for 0.4 s after it was last hidden, then shut over 0.2 s.
  follow(OPEN, 10.6)
  assert.equal(cut.open, 1, "still held")
  follow(OPEN, 10.75)
  assert.ok(Math.abs(cut.open - 0.25) < 1e-9, `easing shut: ${String(cut.open)}`)
  follow(OPEN, 11.2)
  assert.equal(cut.open, 0)
  assert.equal(CUT_UNIFORMS.uCutOn.value, false, "one pass again")
})

// Regression (PR #51 review): sim time going back (a restored state) left the last hidden time ahead of `now`, holding the cut open.
test("when sim time goes back, the cut forgets when the player was last hidden", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 8, view: { y: 270 } }, () => false)
  cut.follow(standing(BEHIND), 100)
  cut.follow(standing(BEHIND), 100.3)
  assert.equal(cut.open, 1)
  // Back to 50 s, in the open: shut within 0.2 s, not held until 100.7 s.
  cut.follow(standing(OPEN), 50)
  cut.follow(standing(OPEN), 50.25)
  assert.equal(cut.open, 0)
})

test("under reduced motion the cut opens and shuts at once; with no player it shuts", () => {
  const cut = new SeeThrough({ yaw: 0, texelsPerMetre: 12, view: { y: 540 } }, () => true)
  cut.follow(standing(BEHIND), 5)
  assert.equal(cut.open, 1)
  cut.shut()
  assert.equal(cut.open, 0)
  assert.equal(CUT_UNIFORMS.uCutOn.value, false)
  // Else the house would stay drawn as its own concrete base, whole.
  assert.ok(CUT_UNIFORMS.uCutHouses.value.every(({ x, y }) => x === 0 && y === 0))
})

test("the ground goes within 10.1 m of the player on foot, 13.5 m in a car and 16.2 m above 16 m/s, in a picture of any height", () => {
  // The pictures of 1280 × 720, 1366 × 768, 2560 × 1440 and 1920 × 1080 windows.
  for (const texels of [360, 384, 480, 540])
    VIEW_HEIGHTS.forEach((height, k) => {
      const cut = new SeeThrough(
        { yaw: 0, texelsPerMetre: texels / height, view: { y: texels } },
        () => true,
      )
      cut.follow(standing(BEHIND), 5)
      const radius = CUT_UNIFORMS.uCutRadius.value
      assert.ok(
        Math.abs(radius - [16.2, 13.5, 10.125][k]!) < 1e-9,
        `${radius} m, ${texels} texels tall, ${height} m`,
      )
      cut.shut()
    })
})

/** The SR445's tunnel by Groppoli: a car on its line, `d` m out of its east mouth (in it where negative). */
const groppoli = () => {
  residentAround([SR445], 300)
  const [, id] = tunnelAt(SR445),
    [west, east] = MAP.derived.mouths.filter((m) => m.road === id).sort((a, b) => a.x - b.x) as [
      MouthEntry,
      MouthEntry,
    ],
    way = Math.hypot(east.x - west.x, east.y - west.y)
  return (d: number): Shown => {
    const x = east.x + ((east.x - west.x) / way) * d,
      y = east.y + ((east.y - west.y) / way) * d,
      z = boreAt(x, y, east.z)?.floor ?? groundZ(x, y, east.z)
    return { x, feet: yOf(z), z: -y, height: 1.5, reach: 2 }
  }
}

test("heading into a road tunnel the earth section opens 2.5 s before its mouth and stays open inside, where nothing hides the player; heading out it goes", () => {
  const car = groppoli(),
    cut = new SeeThrough({ yaw: 0, texelsPerMetre: 12, view: { y: 540 } }, () => false),
    { underground } = cut,
    FPS = 60,
    SPEED = 10
  let now = 0,
    opened = Number.NaN
  for (let d = 45; d > -40; d -= SPEED / FPS, now += 1 / FPS) {
    cut.follow(car(d), now)
    if (Number.isNaN(opened) && underground.open > 0) opened = d
    if (d < 0) assert.equal(underground.open, 1, `${d} m: open before the mouth`)
    if (d < -10) assert.equal(cut.open, 0, `${d} m: no ghosts inside`)
  }
  assert.ok(opened > 20 && opened <= 26, `opened ${opened} m out at ${SPEED} m/s`)
  assert.ok(underground.earth.visible)
  assert.equal(SECTION_UNIFORMS.uSectionOpen.value.x, 0, "down at its level")
  for (let d = -40; d < 30; d += SPEED / FPS, now += 1 / FPS) cut.follow(car(d), now)
  assert.equal(underground.open, 0)
  assert.equal(underground.earth.visible, false)
  assert.ok(SECTION_UNIFORMS.uSectionOpen.value.x < 0, "none for the shaders")
})

test("the earth section opens once its field is worked out, within a dozen frames and all at once under reduced motion, and goes at once with no player", () => {
  const car = groppoli(),
    cut = new SeeThrough({ yaw: 0, texelsPerMetre: 12, view: { y: 540 } }, () => true),
    opens = Array.from({ length: 12 }, (_, i) => {
      cut.follow(car(-20), 1 + i / 60)
      return cut.underground.open
    })
  assert.equal(opens[0], 0, "no field yet: the hill stays")
  assert.equal(opens.at(-1), 1)
  assert.ok(opens.every((open) => open === 0 || open === 1))
  cut.shut()
  assert.equal(cut.underground.open, 0)
  assert.equal(cut.underground.earth.visible, false)
})
