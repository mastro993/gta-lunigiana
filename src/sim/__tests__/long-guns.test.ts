import assert from "node:assert/strict"
import { test } from "node:test"

import type { Touch } from "@typeonce/ritmo-browser"

import type { TouchAction } from "../controls.ts"
import { GUN_CLASSES, GUNS } from "../guns.ts"
import { shotSteps } from "../spread.ts"
import { press } from "../testing-controls.ts"
import { armed } from "./armoury.ts"
import { click, ringOf } from "./shooter.ts"

/** Frames in `seconds`. */
const s = (seconds: number) => Math.round(seconds * 60)
/** The Schietti 12 in hand from frame 5. */
const SCHIETTI = press(5, "thirdGun")

test("a pull of the Schietti 12 spends one shell and sends its pellets, each its own way inside the spread", () => {
  const game = armed(["schietti12"], { keys: SCHIETTI, mouse: click(20) })
  game.run(30)
  const [shot] = game.heard.shots
  assert.equal(game.heard.shots.length, 1)
  assert.equal(shot!.rays.length, GUNS.schietti12.pellets)
  assert.equal(new Set(shot!.rays.map((ray) => `${ray.x} ${ray.y}`)).size, shot!.rays.length)
  assert.equal(game.held().guns!.rounds, 7)
})

test("the Schietti 12 loads a shell every half second, and a shot stops the loading", () => {
  const game = armed(["schietti12"], {
    keys: [...SCHIETTI, ...press(s(3), "reload")],
    mouse: [...click(20), ...click(s(1)), ...click(s(2)), ...click(s(4.2)), ...click(s(5))],
  })
  const rounds = () => game.held().guns!.rounds
  game.run(s(3))
  assert.equal(rounds(), 5)
  game.run(s(0.6))
  assert.equal(rounds(), 6, "one shell in after half a second")
  game.run(s(0.5))
  assert.equal(rounds(), 7, "and another")
  game.run(s(1.9))
  assert.deepEqual([rounds(), game.held().aiming!.reload], [5, 0], "two shots, no more loading")
  assert.equal(game.heard.shots.length, 5)
  assert.equal(game.held().guns!.stocks.shotgun, 16 - 2)
})

test("an empty Schietti 12 loads until it is full", () => {
  const clicks = Array.from({ length: 9 }, (_, i) => click(20 + 40 * i)).flat()
  const game = armed(["schietti12"], { keys: SCHIETTI, mouse: clicks })
  game.run(s(6) + 8 * s(0.5) + 5)
  assert.equal(game.heard.shots.length, 8)
  assert.equal(game.held().guns!.rounds, 8)
  assert.equal(game.held().guns!.stocks.shotgun, 8)
  assert.equal(game.held().aiming!.reload, 0)
})

test("the Motosega 42 fires on while the button is held, 800 rounds a minute, and stops with it", () => {
  const game = armed(["motosega42"], {
    keys: press(5, "thirdGun"),
    mouse: [
      { frame: 20, press: ["primary"] },
      { frame: 200, release: ["primary"] },
    ],
  })
  game.run(260)
  const steps = game.heard.shots.map((shot) => shot.step)
  assert.equal(steps.length, 40, "three seconds at 800 a minute")
  const gaps = steps.slice(1).map((step, i) => step - steps[i]!)
  assert.deepEqual(
    [...new Set(gaps)].toSorted((a, b) => a - b),
    [4, 5],
  )
  assert.equal(game.held().guns!.rounds, 60)
  assert.equal(shotSteps("motosega42", 100) + shotSteps("motosega42", 99), 9)
})

test("at the touch stick's edge the Motosega 42 repeats at its own rate", () => {
  const touch: Touch.Timeline<TouchAction, "move" | "aim"> = [
    { frame: 5, press: ["gunWheel"] },
    { frame: 6, release: ["gunWheel"] },
    { frame: 8, press: ["thirdGun"] },
    { frame: 9, release: ["thirdGun"] },
    { frame: 20, sticks: { aim: { x: 1, y: 0 } } },
  ]
  const game = armed(["motosega42"], { touch })
  game.run(200)
  assert.equal(game.heard.shots.length, 40)
})

test("the Motosega 42 fires walking and standing, never at a run", () => {
  const fires = (keys: Parameters<typeof press>[1][]) => {
    const game = armed(["motosega42"], {
      keys: [...press(5, "thirdGun"), { frame: 10, press: keys }],
      mouse: [{ frame: 40, press: ["primary"] }],
    })
    game.run(100)
    return game.heard.shots.length
  }
  assert.ok(fires(["up"]) > 5, "walking")
  assert.equal(fires(["up", "sprint"]), 0, "running")
})

test("held down for 2 s, an automatic gun fires at its rate and any other once", () => {
  const shots = { basco92: 1, pitone: 1, basco12: 19, kalinka47: 20, dragone: 1, barile50: 1 }
  for (const [gun, want] of Object.entries(shots) as Array<[keyof typeof shots, number]>) {
    const game = armed([gun], {
      // A small gun takes the Basco 92's neighbouring slot, a long one the third.
      keys: press(
        5,
        gun === "basco92"
          ? "firstGun"
          : GUN_CLASSES[GUNS[gun].class].size === "small"
            ? "secondGun"
            : "thirdGun",
      ),
      mouse: [
        { frame: 60, press: ["primary"] },
        { frame: 60 + s(2), release: ["primary"] },
      ],
    })
    game.run(240)
    assert.equal(game.heard.shots.length, want, gun)
    assert.ok(
      game.heard.shots.every((shot) => shot.gun === gun),
      gun,
    )
  }
})

test("the Kalinka 47's ring is tight for the first rounds of a burst and wide by the tenth", () => {
  const game = armed(["kalinka47"], {
    keys: press(5, "thirdGun"),
    mouse: [
      { frame: 10, press: ["secondary"] },
      { frame: 60, press: ["primary"] },
    ],
  })
  game.run(59)
  /** The ring each round left with, degrees. */
  const rings: Array<number> = []
  let ring = ringOf(game)
  game.run(90, () => {
    if (game.heard.shots.length > rings.length) rings.push(ring)
    ring = ringOf(game)
  })
  assert.ok(Math.max(...rings.slice(0, 3)) <= 2.5, `the first three: ${rings.slice(0, 3)}`)
  assert.ok(rings[9]! > 5, `the tenth: ${rings[9]}`)
})
