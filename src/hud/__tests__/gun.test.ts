import assert from "node:assert/strict"
import { test } from "node:test"

import type { GunViewModel } from "../../sim/index.ts"
import { makeGunCorner } from "../gun.ts"

const PLACES = ["firstGun", "secondGun", "thirdGun", "fourthGun", "handsFree"]

/** Enough of the page for the corner and the wheel, and what each node shows. */
const page = () => {
  const node = () => {
    const classes = new Set<string>(),
      href = { value: "" },
      use = {
        getAttribute: () => href.value,
        setAttribute: (_: string, value: string) => void (href.value = value),
      },
      span = { textContent: "" }
    return {
      hidden: true,
      textContent: "",
      classes,
      href,
      span,
      classList: {
        toggle: (name: string, on: boolean) => void classes[on ? "add" : "delete"](name),
      },
      querySelector: (selector: string) => (selector === "use" ? use : span),
    }
  }
  const nodes = new Map<string, ReturnType<typeof node>>()
  const at = (id: string) => nodes.get(id) ?? nodes.set(id, node()).get(id)!
  const corner = makeGunCorner({ getElementById: at } as unknown as Document)
  return { corner, at }
}

/** The Schietti 12 in hand, from the third slot, with a Basco 92 in the first. */
const GUN: GunViewModel = {
  gun: "schietti12",
  name: "Schietti 12",
  rounds: 3,
  stock: 16,
  drawn: true,
  reloading: false,
  shells: true,
  slots: [
    { gun: "basco92", name: "Basco 92" },
    null,
    { gun: "schietti12", name: "Schietti 12" },
    null,
  ],
  held: 2,
}

test("the corner draws the gun in hand, and counts the shells as they go in", () => {
  const { corner, at } = page()
  const rounds = () => at("hud-gun-rounds").textContent
  corner.draw(GUN, true)
  assert.equal(at("hud-gun").href.value, "#gun-schietti12")
  assert.equal(at("hud-touch-gunWheel").href.value, "#gun-schietti12")
  corner.draw({ ...GUN, reloading: true }, true)
  assert.equal(rounds(), "3")
  corner.draw({ ...GUN, gun: "basco92", shells: false, reloading: true }, true)
  assert.equal(rounds(), "–")
})

test("the wheel shows while it is open, each place its gun, and rings the one picked, else the one held", () => {
  const { corner, at } = page()
  const places = () => PLACES.map((action) => at(`hud-touch-${action}`))
  const ringed = () => PLACES.filter((_, i) => places()[i]!.classes.has("picked"))
  corner.draw(GUN, true)
  assert.equal(at("hud-wheel").hidden, true)
  corner.draw({ ...GUN, wheel: { pick: null } }, true)
  assert.equal(at("hud-wheel").hidden, false)
  assert.deepEqual(ringed(), ["thirdGun"])
  assert.deepEqual(
    places()
      .slice(0, 4)
      .map((place) => [place.href.value, place.span.textContent, place.classes.has("empty")]),
    [
      ["#gun-basco92", "Basco 92", false],
      ["", "", true],
      ["#gun-schietti12", "Schietti 12", false],
      ["", "", true],
    ],
  )
  corner.draw({ ...GUN, wheel: { pick: -1 } }, true)
  assert.deepEqual(ringed(), ["handsFree"])
  corner.draw({ ...GUN, wheel: { pick: 0 } }, true)
  assert.deepEqual(ringed(), ["firstGun"])
  corner.draw(GUN, true)
  assert.equal(at("hud-wheel").hidden, true)
})
