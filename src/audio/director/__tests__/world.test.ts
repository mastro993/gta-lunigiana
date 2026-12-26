import assert from "node:assert/strict"
import { test } from "node:test"

import { diffraction } from "../../acoustics.ts"
import { type Bell, bells } from "../../places.ts"
import type { Frame } from "../frame.ts"
import { SILENT } from "../hearing.ts"
import { TOWERS } from "../levels.ts"
import { SPAWN, seeded } from "../testing.ts"
import { loudestTowers } from "../world.ts"
import { ringsAt, sortedTowers } from "./ring.ts"

test("the hour's towers are the loudest four of all in earshot, at the spawn", () => {
  assert.ok(ringsAt([SPAWN]) > TOWERS)
})

/** A made-up way to a tower: its level in the clear, its worst edge, m, and its level behind that and the woods. */
interface Way {
  readonly clear: number
  readonly delta: number
  readonly level: number
}

/** `loudestTowers` picks what sorting all of `ways` does, heard over 15 dB; how many of the ways it measured. */
const picksAsSorted = (ways: ReadonlyArray<Way>): number => {
  const listed = bells.slice(0, ways.length),
    to = new Map(listed.map((bell, i) => [bell, ways[i]!]))
  let measured = 0
  const path: Frame["path"] = (key, source) => {
    if (key !== undefined) measured++
    const { clear, level: heard } = to.get(source as Bell)!,
      level = key === undefined ? clear : heard
    return { ...SILENT, level, audible: level > 15 }
  }
  const picked = loudestTowers(path, (bell, delta) => to.get(bell)!.delta > delta, listed),
    count = measured
  assert.deepEqual(
    picked.map((bell) => listed.indexOf(bell)),
    sortedTowers(path, listed).map((bell) => listed.indexOf(bell)),
    JSON.stringify(ways),
  )
  return count
}

test("the hour's towers are the loudest four, equals in the list's order, whatever stands in the way of each", () => {
  // The first is measured last of the five, and the deepest edge takes it down to the others' very level: it still rings.
  const other = { clear: 41, delta: 30, level: 22 }
  picksAsSorted([{ clear: 37, delta: 30, level: 22 }, other, other, other, other])
  // Few levels, edges and woods, so that many towers tie.
  const random = seeded(3),
    pick = (from: ReadonlyArray<number>) => from[Math.floor(random() * from.length)]!
  let measured = 0,
    towers = 0
  for (let round = 0; round < 2000; round++) {
    const ways = Array.from({ length: Math.floor(random() * 24) }, () => {
      const delta = pick([0, 0, 0.03, 0.05, 0.1, 0.25, 0.5, 1, 30]),
        { loss } = diffraction(delta),
        clear = pick([20, 22, 26]) + pick([0, loss])
      return { clear, delta, level: clear - loss - pick([0, 0, 4]) }
    })
    towers += ways.length
    measured += picksAsSorted(ways)
  }
  assert.ok(measured < towers, `${measured} of ${towers} ways measured`)
})
