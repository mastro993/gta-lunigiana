import assert from "node:assert/strict"
import { test } from "node:test"

import {
  censusCounts,
  censusFile,
  type Counts,
  type FloorCounts,
  floorsOf,
  mostlyOld,
  type Section,
  sectionsAt,
} from "../census.ts"

const HEAD = "SEZ2011;P1;E8;E9;E10;E11;E12;E13;E14;E15;E16;E17;E18;E19;E20"
const section = (counts: Partial<Section>): Section => ({
  homes: 10,
  pre1946: 0,
  floors: [0, 10, 0, 0],
  rings: [],
  ...counts,
})

test("censusCounts reads each section's homes, those built before 1946 and their floors, and leaves out one with none", () => {
  const counts = censusCounts(
    [HEAD, "110;9;4;3;1;0;0;0;0;0;2;1;5;3;1", "111;0;0;0;0;0;0;0;0;0;0;0;0;0;0", ""].join("\r\n"),
  )
  assert.deepEqual([...counts], [["110", { homes: 10, pre1946: 7, floors: [1, 5, 3, 1] }]])
})

test("censusCounts throws on a table that lacks a column or a count", () => {
  assert.throws(() => censusCounts("SEZ2011;E8\n1;2"), /no column E9/)
  assert.throws(() => censusCounts(`${HEAD}\n1;0;1;x;0;0;0;0;0;0;0;1;0;0;0`), /section 1: E9 is x/)
})

test("censusFile keeps the sections with homes that meet a box, by id", () => {
  const square = (id: string, x: number) => ({
    parts: [
      [
        [x, 0],
        [x, 10.04],
        [x + 10, 10],
      ] as const,
    ],
    attrs: { SEZ2011: id },
  })
  const counted: Counts = { homes: 1, pre1946: 1, floors: [1, 0, 0, 0] }
  const { sections } = censusFile(
    // ISTAT's tables write an id as a number, with decimals.
    [square("3.000", 0), square("2", 5), square("1", 100), square("4", 0)],
    new Map([
      ["1", counted],
      ["2", counted],
      ["3", counted],
    ]),
    [[8, 0, 20, 5]],
  )
  assert.deepEqual(
    sections.map(({ id, rings }) => [id, rings]),
    [
      ["2", [[5, 0, 5, 10, 15, 10]]],
      ["3", [[0, 0, 0, 10, 10, 10]]],
    ],
  )
})

test("sectionsAt finds the section round a point, and none in its hole", () => {
  const ring = (a: number, b: number) => [a, a, b, a, b, b, a, b],
    outer = section({ rings: [ring(0, 300), ring(100, 200)] }),
    inner = section({ rings: [ring(120, 180)] })
  const at = sectionsAt([outer, inner])
  assert.equal(at(50, 50), outer)
  assert.equal(at(150, 150), inner)
  assert.equal(at(110, 110), undefined)
  assert.equal(at(400, 50), undefined)
})

test("mostlyOld: six in ten or more of a section's homes built before 1946", () => {
  assert.equal(mostlyOld(section({ pre1946: 6 })), true)
  assert.equal(mostlyOld(section({ pre1946: 5 })), false)
  assert.equal(mostlyOld(undefined), false)
})

test("floorsOf gives each section's homes its shares of floors, the largest footprints the most", () => {
  const homes = (floors: FloorCounts, areas: ReadonlyArray<number>, from = 1) => {
    const held = section({ floors })
    return areas.map((area, i) => ({ id: from + i, area, section: held }))
  }
  const first = homes([2, 4, 1, 1], [90, 300, 20, 100]),
    second = homes([0, 0, 3, 0], [50, 60], 10)
  const floors = floorsOf([...first, ...second])
  // Half the homes the census counted stand here: an eighth of four rounds up to one.
  assert.deepEqual(
    [1, 2, 3, 4, 10, 11].map((id) => floors.get(id)),
    [2, 4, 1, 2, 3, 3],
  )
  // Equal footprints take their order by id, whatever order they come in.
  const row = homes([1, 1, 0, 0], [80, 80, 80, 80])
  assert.deepEqual(floorsOf(row), floorsOf(row.toReversed()))
})
