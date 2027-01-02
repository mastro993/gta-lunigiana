import assert from "node:assert/strict"
import { test } from "node:test"

import type { Gamepad, Pointer, Touch } from "@typeonce/ritmo-browser"
import { Ops } from "@typeonce/ritmo-math"

import { WHEEL } from "../carried.ts"
import type { TouchAction } from "../controls.ts"
import { type GUN_KEYS, GUNS } from "../guns.ts"
import { GiveGun } from "../index.ts"
import { press, type Timeline } from "../testing-controls.ts"
import { armed } from "./armoury.ts"
import { click, type play } from "./shooter.ts"

/** Frames in `seconds`. */
const s = (seconds: number) => Math.round(seconds * 60)
/** What the player holds now: a slot, or −1 hands free. */
const held = (game: ReturnType<typeof play>) => game.held().guns!.held
/** Runs `game` to frame `to` and says what is held there. */
const through = (game: ReturnType<typeof play>, frames: ReadonlyArray<number>) => {
  let at = 0
  return frames.map((to) => {
    game.run(to - at)
    at = to
    return held(game)
  })
}
const names = (game: ReturnType<typeof play>) =>
  game.held().guns!.slots.map((slot) => slot?.gun ?? null)

test("a gun taken goes into a free slot of its size, and with both full into the hand's, or the first, of that size", () => {
  const game = armed(["schietti12", "basco92", "motosega42"])
  game.run(5)
  assert.deepEqual(names(game), ["basco92", "basco92", "schietti12", "motosega42"])
  assert.equal(held(game), 0, "taking a gun draws none")

  const inHand = armed(["basco92", "schietti12", "motosega42"], {
    keys: [...press(10, "fourthGun"), ...press(30, "handsFree")],
  })
  inHand.run(15)
  inHand.runtime.send(GiveGun, { gun: "schietti12" })
  inHand.run(5)
  assert.deepEqual(names(inHand), ["basco92", "basco92", "schietti12", "schietti12"])
  inHand.run(20)
  inHand.runtime.send(GiveGun, { gun: "motosega42" })
  inHand.run(2)
  assert.deepEqual(names(inHand), ["basco92", "basco92", "motosega42", "schietti12"])
})

/** The slots filled by these are 0 and 2: 1 and 3 stay empty. */
const GAPS = ["schietti12"] as const
const FULL = ["basco92", "schietti12", "motosega42"] as const

test("the keys reach every filled slot and hands free, and skip the empty ones", () => {
  const keys = ["thirdGun", "secondGun", "handsFree", "fourthGun", "firstGun"] as const,
    timeline: Timeline = keys.flatMap((key, i) => press(10 * (i + 1), key)),
    frames = keys.map((_, i) => 10 * (i + 1) + 5)
  assert.deepEqual(through(armed(GAPS, { keys: timeline }), frames), [2, 2, -1, -1, 0])
  assert.deepEqual(through(armed(FULL, { keys: timeline }), frames), [2, 1, -1, 3, 0])
})

test("the mouse wheel steps through hands free and the filled slots, both ways", () => {
  const roll = (frame: number, y: number): Pointer.Timeline => [{ frame, wheel: { x: 0, y } }]
  const wheel = (y: number) => [1, 2, 3, 4, 5].flatMap((i) => roll(10 * i, y)),
    frames = [1, 2, 3, 4, 5].map((i) => 10 * i + 5)
  assert.deepEqual(through(armed(GAPS, { mouse: wheel(100) }), frames), [2, -1, 0, 2, -1])
  assert.deepEqual(through(armed(GAPS, { mouse: wheel(-100) }), frames), [-1, 2, 0, -1, 2])
  assert.deepEqual(through(armed(FULL, { mouse: wheel(100) }), frames), [1, 2, 3, -1, 0])
})

/** The right stick pushed at the wheel's place `at`. */
const toward = (at: number) => {
  const turns = WHEEL.indexOf(at as (typeof WHEEL)[number]) / WHEEL.length
  return { x: Ops.sin(turns * 2 * Math.PI), y: -Ops.cos(turns * 2 * Math.PI) }
}
/** The left bumper held from `frame`, the stick pushed at `at` meanwhile and let go before it. */
const pick = (frame: number, at: number): Gamepad.Timeline => [
  { frame, press: ["leftBumper"] },
  { frame: frame + 20, right: toward(at) },
  { frame: frame + 25, right: { x: 0, y: 0 } },
  { frame: frame + 30, release: ["leftBumper"] },
]

test("the pad's wheel reaches every filled slot and hands free, skips the empty ones, and a tap takes the last", () => {
  const picks = [2, -1, 1, 0, 3]
  const game = armed(GAPS, { gamepad: picks.flatMap((at, i) => pick(40 * i + 10, at)) })
  assert.deepEqual(
    through(
      game,
      picks.map((_, i) => 40 * i + 45),
    ),
    // Empty, the second and the fourth places pick nothing.
    [2, -1, -1, 0, 0],
  )
  assert.equal(game.view()!.gun!.wheel, undefined, "shut once let go")

  // Swept on over an empty place, the stick keeps what it picked before.
  const swept = armed(GAPS, {
    gamepad: [
      { frame: 10, press: ["leftBumper"] },
      { frame: 20, right: toward(2) },
      { frame: 25, right: toward(3) },
      { frame: 30, release: ["leftBumper"] },
    ],
  })
  swept.run(28)
  assert.deepEqual(swept.view()!.gun!.wheel, { pick: 2 })
  swept.run(5)
  assert.equal(held(swept), 2)

  const full = [1, 2, 3, -1, 0]
  assert.deepEqual(
    through(
      armed(FULL, { gamepad: full.flatMap((at, i) => pick(40 * i + 10, at)) }),
      full.map((_, i) => 40 * i + 45),
    ),
    full,
  )

  const tap = (frame: number): Gamepad.Timeline => [
    { frame, press: ["leftBumper"] },
    { frame: frame + 1, release: ["leftBumper"] },
  ]
  const tapped = armed(GAPS, {
    gamepad: [...pick(10, 2), ...tap(50), ...tap(60), { frame: 70, press: ["leftBumper"] }],
  })
  assert.deepEqual(through(tapped, [45, 55, 65]), [2, 0, 2])
  // Held longer than a tap with nothing picked, it changes nothing.
  tapped.run(s(1))
  assert.deepEqual(tapped.view()!.gun!.wheel, { pick: null })
  assert.equal(held(tapped), 2)
})

test("a tap on the gun's icon opens the wheel, and one on a place takes it", () => {
  const tap = (frame: number, button: TouchAction): Touch.Timeline<TouchAction, "move" | "aim"> => [
    { frame, press: [button] },
    { frame: frame + 1, release: [button] },
  ]
  const places = ["thirdGun", "handsFree", "secondGun", "firstGun", "fourthGun"] as const,
    touch = places.flatMap((place, i) => [
      ...tap(20 * i + 10, "gunWheel"),
      ...tap(20 * i + 20, place),
    ]),
    frames = places.map((_, i) => 20 * i + 25)
  assert.deepEqual(through(armed(GAPS, { touch }), frames), [2, -1, -1, 0, 0])
  assert.deepEqual(through(armed(FULL, { touch }), frames), [2, -1, 1, 0, 3])

  const open = armed(GAPS, { touch: [...tap(5, "gunWheel"), ...tap(40, "gunWheel")] })
  open.run(30)
  assert.deepEqual(open.view()!.gun!.wheel, { pick: null }, "it stays open with no finger on it")
  open.run(20)
  assert.equal(open.view()!.gun!.wheel, undefined)
})

/** Every round there is: in the magazines and in the stocks. */
const rounds = (game: ReturnType<typeof play>) => {
  const { slots, stocks } = game.held().guns!
  return (
    slots.reduce((sum, slot) => sum + (slot?.rounds ?? 0), 0) +
    Object.values(stocks).reduce((sum, stock) => sum + stock, 0)
  )
}

test("rounds neither appear nor vanish as guns are taken, swapped and reloaded, cut short too", () => {
  const game = armed([], {
    keys: [
      // The Basco: a reload run to its end, one cut short by switching, one by a punch.
      ...press(40, "reload"),
      ...press(s(3), "secondGun"),
      ...press(s(4), "reload"),
      ...press(s(4.5), "thirdGun"),
      // The Schietti: shells one by one, stopped by a shot.
      ...press(s(7), "reload"),
      // The Motosega: a reload cut short by a punch.
      ...press(s(9), "fourthGun"),
      ...press(s(11), "reload"),
      ...press(s(13), "punch"),
      ...press(s(14), "fourthGun"),
    ],
    mouse: [
      ...click(20),
      ...click(s(3.5)),
      ...[5, 5.6, 6.2].flatMap((t) => click(s(t))),
      ...click(s(7.7)),
      ...click(s(10)),
    ],
  })
  /** What the guns taken since the start added, loaded and spare. */
  let added = 0
  const take = (gun: (typeof GUN_KEYS)[number]) => {
    const before = rounds(game)
    game.runtime.send(GiveGun, { gun })
    game.run(1)
    added += rounds(game) - before
    return rounds(game) - before
  }
  const FIRST = 15 + 30
  let frame = 0
  const until = (to: number) => {
    game.run(to - frame, () => {
      assert.equal(rounds(game), FIRST + added - game.heard.shots.length, `step ${frame}`)
      frame++
    })
  }
  assert.equal(take("basco92"), 15 + 30, "loaded, with two magazines")
  assert.equal(take("schietti12"), 8 + 16)
  assert.equal(take("motosega42"), 100 + 200)
  frame = 3
  until(s(15))
  assert.equal(game.heard.shots.length, 7)
  const guns = game.held().guns!
  assert.equal(guns.slots[0]!.rounds, 15, "reloaded")
  assert.equal(guns.slots[1]!.rounds, 14, "its reload was cut short by switching")
  assert.equal(
    guns.slots[2]!.rounds,
    5,
    "three fired, one shell in before the shot that stops the loading",
  )
  assert.equal(guns.slots[3]!.rounds, 99, "its reload was cut short by the punch")

  // The one exception, until a gun can be dropped (#419): the one replaced is gone with its loaded rounds.
  const before = rounds(game),
    replaced = game.held().guns!.slots[3]!.rounds
  game.runtime.send(GiveGun, { gun: "schietti12" })
  game.run(1)
  assert.equal(rounds(game), before - replaced + 8 + 16)
})

test("the spare rounds go to their class's stock up to its ceiling", () => {
  const game = armed(["basco92", "basco92", "basco92", "schietti12", "schietti12"])
  game.run(8)
  assert.deepEqual(game.held().guns!.stocks, { pistol: 90, shotgun: 32, lmg: 0 })
  game.runtime.send(GiveGun, { gun: "schietti12" })
  game.runtime.send(GiveGun, { gun: "motosega42" })
  game.runtime.send(GiveGun, { gun: "motosega42" })
  game.run(1)
  assert.deepEqual(game.held().guns!.stocks, { pistol: 90, shotgun: 40, lmg: 300 })
})

test("a gun taken in place of the one in hand starts afresh, its reload lost", () => {
  const game = armed(["basco92"], { keys: press(20, "reload"), mouse: click(5) })
  game.run(40)
  assert.ok(game.held().aiming!.reload > 0)
  game.runtime.send(GiveGun, { gun: "basco92" })
  game.run(1)
  assert.equal(game.held().aiming!.reload, 0)
  assert.equal(game.held().guns!.rounds, GUNS.basco92.magazine)
})
