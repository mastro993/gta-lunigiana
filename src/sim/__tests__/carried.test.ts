import assert from "node:assert/strict"
import { test } from "node:test"

import type { Gamepad, Pointer, Touch } from "@typeonce/ritmo-browser"
import { Ops } from "@typeonce/ritmo-math"

import { FIRST_GUNS, WHEEL } from "../carried.ts"
import type { Aim, DeviceControls, TouchAction } from "../controls.ts"
import { type GUN_KEYS, GUNS } from "../guns.ts"
import { GiveGun } from "../index.ts"
import { parkedCar } from "../spawning.ts"
import { press, type Timeline } from "../testing-controls.ts"
import { door, ON_BATTISTI } from "../testing.ts"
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
  assert.deepEqual(game.held().guns!.stocks, { ...FIRST_GUNS.stock, pistol: 90, shotgun: 32 })
  game.runtime.send(GiveGun, { gun: "schietti12" })
  game.runtime.send(GiveGun, { gun: "motosega42" })
  game.runtime.send(GiveGun, { gun: "motosega42" })
  game.run(1)
  assert.deepEqual(game.held().guns!.stocks, {
    ...FIRST_GUNS.stock,
    pistol: 90,
    shotgun: 40,
    lmg: 300,
  })
})

test("every other class stops at its own ceiling too", () => {
  const most = { pitone: 36, basco12: 160, kalinka47: 180, dragone: 60, barile50: 30 } as const
  for (const [gun, stock] of Object.entries(most) as Array<[keyof typeof most, number]>) {
    const game = armed(Array.from({ length: 5 }, () => gun))
    game.run(8)
    const { magazine, class: gunClass } = GUNS[gun]
    assert.equal(game.held().guns!.stocks[gunClass], Math.min(stock, 10 * magazine), gun)
  }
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

/** The aim as the host reads it off a stick, in a view not turned. */
const byStick = ({ vectors }: DeviceControls): Aim => ({
  by: "stick",
  x: vectors.aim.x,
  y: 0 - vectors.aim.y,
  yaw: 0,
})
/** A stick at `degrees` clockwise from the top of the screen, pushed as far as `push`. */
const lean = (degrees: number, push = 1) => ({
  x: push * Ops.sin((degrees * Math.PI) / 180),
  y: -push * Ops.cos((degrees * Math.PI) / 180),
})
const REST = { x: 0, y: 0 }
/** The Basco in hand after the Schietti: slot 0 held, slot 2 the last, aimed by the pad's stick. */
const aiming = (gamepad: Gamepad.Timeline) =>
  armed(["schietti12"], {
    keys: [...press(5, "thirdGun"), ...press(8, "firstGun")],
    gamepad,
    aimOf: byStick,
  })
/** The way the gun points, degrees clockwise from north, as the stick's are. */
const way = (game: ReturnType<typeof play>) => {
  const { x, y } = game.view()!.gun!.aim!,
    { pose } = game.view()!
  return (Math.round((Ops.atan2(x - pose.x, y - pose.y) * 180) / Math.PI) + 360) % 360
}

test("a tap of LB takes the last gun wherever the stick leans", () => {
  for (const degrees of [0, 72, 144, 216, 288]) {
    const game = aiming([
      { frame: 10, right: lean(degrees) },
      { frame: 20, press: ["leftBumper"] },
      { frame: 24, release: ["leftBumper"] },
    ])
    game.run(30)
    assert.equal(held(game), 2, `leaning ${degrees}°`)
    assert.equal(way(game), degrees, "and aims on with it")
  }
})

test("a stick already leaning as LB goes down picks nothing until it has moved", () => {
  const open = (...then: Gamepad.Timeline) => {
    const game = aiming([
      { frame: 10, right: lean(144, 0.8) },
      { frame: 20, press: ["leftBumper"] },
      // A thumb's wobble, and pushed on the same way.
      { frame: 25, right: lean(160, 0.9) },
      { frame: 30, right: lean(144) },
      ...then,
      { frame: 60, release: ["leftBumper"] },
    ])
    game.run(55)
    const { pick } = game.view()!.gun!.wheel!
    game.run(10)
    return [pick, held(game)]
  }
  assert.deepEqual(open(), [null, 0], "unmoved")
  assert.deepEqual(open({ frame: 40, right: lean(216) }), [null, 0], "over an empty place")
  assert.deepEqual(open({ frame: 40, right: lean(288) }), [-1, -1], "turned to hands free")
  assert.deepEqual(
    open({ frame: 40, right: REST }, { frame: 45, right: lean(144) }),
    [2, 2],
    "let go and pushed the same way again",
  )
})

test("while the wheel is open the stick moves neither the crosshair, its ring nor the bullets", () => {
  const game = aiming([
    { frame: 10, right: lean(90) },
    { frame: 20, press: ["rightTrigger"] },
    { frame: 100, press: ["leftBumper"] },
    { frame: 130, right: lean(288) },
    { frame: 250, release: ["leftBumper"] },
  ])
  game.run(99)
  const before = game.view()!.gun!.aim!,
    { toward, x, y } = game.held().aiming!
  const fired = game.heard.shots.length
  game.run(150, () => {
    const now = game.held().aiming!
    assert.equal(now.toward, toward)
    assert.deepEqual([now.x, now.y], [x, y])
    assert.ok(now.swing < 1e-3)
    assert.ok(game.view()!.gun!.aim!.radius <= before.radius * 1.5, "no swing opens the ring")
    if (game.heard.shots.length === fired) game.runtime.send(GiveGun, { gun: "motosega42" })
  })
})

test("after a pick the stick aims again only once it has come to rest", () => {
  const game = aiming([
    { frame: 10, right: lean(90) },
    { frame: 20, press: ["leftBumper"] },
    { frame: 30, right: lean(144) },
    { frame: 40, release: ["leftBumper"] },
    // Sprung halfway back, then pushed on round.
    { frame: 60, right: lean(144, 0.3) },
    { frame: 70, right: lean(200) },
    { frame: 90, right: REST },
    { frame: 100, right: lean(200) },
    // A later tap with the stick unmoved leaves it aiming.
    { frame: 110, press: ["leftBumper"] },
    { frame: 112, release: ["leftBumper"] },
    { frame: 120, right: lean(30) },
  ])
  /** The street's heading, which they face with the gun down and the stick at rest. */
  const street = 104,
    ways = [55, 65, 85, 95, 105, 118, 125]
  let at = 0
  assert.deepEqual(
    ways.map((to) => {
      game.run(to - at)
      at = to
      return way(game)
    }),
    [90, 90, 90, street, 200, 200, 30],
  )
  assert.equal(held(game), 0, "the Schietti picked, then the tap's last")
})

test("the touch screen's wheel leaves its stick aiming", () => {
  const game = armed(["schietti12"], {
    touch: [
      { frame: 10, press: ["gunWheel"] },
      { frame: 11, release: ["gunWheel"] },
      { frame: 15, sticks: { aim: { x: 0.8, y: 0 } } },
      { frame: 30, sticks: { aim: { x: 0, y: 0.8 } } },
    ],
    aimOf: byStick,
  })
  game.run(25)
  assert.equal(way(game), 90)
  game.run(10)
  assert.equal(way(game), 180)
  assert.deepEqual(game.view()!.gun!.wheel, { pick: null })
})

const touched = (
  frame: number,
  button: TouchAction,
): Touch.Timeline<TouchAction, "move" | "aim"> => [
  { frame, press: [button] },
  { frame: frame + 1, release: [button] },
]

test("a key, the mouse wheel and a place on the wheel each shut it", () => {
  const ways = [
    { keys: press(20, "thirdGun") },
    { mouse: [{ frame: 20, wheel: { x: 0, y: 100 } }] },
    { touch: touched(20, "thirdGun") },
  ]
  for (const { touch = [], ...others } of ways) {
    const game = armed(["schietti12"], { ...others, touch: [...touched(5, "gunWheel"), ...touch] })
    game.run(15)
    assert.ok(game.view()!.gun!.wheel)
    game.run(10)
    assert.deepEqual([game.view()!.gun!.wheel, held(game)], [undefined, 2])
  }
})

test("getting into a car shuts the wheel, and nothing switches at the wheel of one", () => {
  const game = armed(
    ["schietti12"],
    {
      keys: [...press(20, "action"), ...press(60, "thirdGun"), ...press(70, "handsFree")],
      mouse: [{ frame: 80, wheel: { x: 0, y: 100 } }],
      touch: [...touched(5, "gunWheel"), ...touched(90, "gunWheel"), ...touched(100, "thirdGun")],
    },
    { at: door(ON_BATTISTI), cast: { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] } },
  )
  game.run(15)
  assert.ok(game.view()!.gun!.wheel)
  game.run(35)
  assert.equal(game.view()!.mode, "driving")
  assert.equal(game.view()!.gun!.wheel, undefined)
  game.run(60)
  assert.deepEqual([held(game), game.view()!.gun!.wheel], [0, undefined])
})

test("the pad's stick picks leaning more than half way, not less", () => {
  const lean = (far: number) => {
    const game = armed(["schietti12"], {
      gamepad: [
        { frame: 10, press: ["leftBumper"] },
        { frame: 15, right: { x: toward(2).x * far, y: toward(2).y * far } },
        { frame: 30, release: ["leftBumper"] },
      ],
    })
    game.run(25)
    return game.view()!.gun!.wheel!.pick
  }
  assert.deepEqual([lean(0.4), lean(0.6)], [null, 2])
})

// A worn stick never reads zero: it settles a little outside the dead zone, here 0.19 of full tilt raw.
test("after a pick a worn stick that settles just outside the dead zone aims again once pushed", () => {
  const game = aiming([
    { frame: 10, right: lean(90) },
    { frame: 20, press: ["leftBumper"] },
    { frame: 30, right: lean(144) },
    { frame: 40, release: ["leftBumper"] },
    // Sprung back from the place picked, short of the middle.
    { frame: 50, right: lean(144, 0.4) },
    { frame: 52, right: lean(144, 0.05) },
    { frame: 70, right: lean(200) },
  ])
  let at = 0
  assert.deepEqual(
    [45, 51, 65, 75].map((to) => {
      game.run(to - at)
      at = to
      return way(game)
    }),
    // It never swings to the place picked: the gun stays where it was until the stick is pushed again.
    [90, 90, 90, 200],
  )
})
