import assert from "node:assert/strict"
import { test } from "node:test"

import { daysFromCivil } from "../calendar.ts"
import { kindOfDay } from "../holidays.ts"

test("kind of day: Sundays and Italy's national holidays, Easter Monday and 4 October from 2026 included, are holidays; Saturdays and the other days are not", () => {
  const kind = (year: number, month: number, day: number) =>
    kindOfDay(daysFromCivil(year, month, day))
  assert.deepEqual(
    [kind(2026, 10, 22), kind(2026, 10, 24), kind(2026, 10, 25)],
    ["working", "saturday", "holiday"],
    "a Thursday, a Saturday and a Sunday",
  )
  // Each fixed holiday in a year it falls on a weekday, so only the holiday makes it one.
  for (const [year, month, day] of [
    [2027, 1, 1],
    [2027, 1, 6],
    [2028, 4, 25],
    [2028, 5, 1],
    [2027, 6, 2],
    [2028, 8, 15],
    [2027, 10, 4],
    [2027, 11, 1],
    [2027, 12, 8],
    [2026, 12, 25],
    [2028, 12, 26],
  ] as const)
    assert.equal(kind(year, month, day), "holiday", `${day}/${month}/${year}`)
  assert.equal(kind(2026, 12, 24), "working", "Christmas Eve is a working day")
  assert.equal(kind(2024, 10, 4), "working", "4 October 2024, before law 151 of 2025")
  // Easter Monday by the computus, early (2008) and late (2038, Easter on 25 April, its latest) included; Tuesday is a working day.
  for (const [year, month, day] of [
    [2008, 3, 24],
    [2026, 4, 6],
    [2027, 3, 29],
    [2028, 4, 17],
    [2037, 4, 6],
    [2038, 4, 26],
  ] as const) {
    assert.equal(kind(year, month, day), "holiday", `Easter Monday ${year}`)
    assert.equal(kind(year, month, day + 1), "working", `the Tuesday after Easter ${year}`)
  }
})
