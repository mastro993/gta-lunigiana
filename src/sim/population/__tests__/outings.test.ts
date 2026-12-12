import assert from "node:assert/strict"
import { test } from "node:test"

import { daysFromCivil } from "../../sky/calendar.ts"
import { farmAnimalsOut, type Member, outShare, partiesHome } from "../outings.ts"

const WORKING = daysFromCivil(2026, 10, 22),
  SATURDAY = daysFromCivil(2026, 10, 24),
  HOLIDAY = daysFromCivil(2026, 10, 25)
const HOUR = 3600

test("outings: no hour of any kind of day puts out more than the most, a Saturday's 11:00; the working day's 08:00 start puts out 0.6 of it, 03:00 next to nobody", () => {
  for (const day of [WORKING, SATURDAY, HOLIDAY])
    for (let second = 0; second < 24 * HOUR; second += 60) {
      const share = outShare({ day, second })
      assert.ok(share > 0 && share <= 1, `${share} on day ${day} at ${second} s`)
    }
  assert.equal(outShare({ day: SATURDAY, second: 11 * HOUR }), 1)
  assert.equal(outShare({ day: WORKING, second: 8 * HOUR }), 0.6)
  assert.ok(outShare({ day: WORKING, second: 3 * HOUR }) <= 0.02)
})

test("outings: the cows and pigs are out from 07:00 to 19:00", () => {
  assert.deepEqual(
    [6.99, 7, 18.99, 19].map((hour) => farmAnimalsOut(hour * HOUR)),
    [false, true, true, false],
  )
})

/** A party led by `leader`, its leader and each follower at the distance given, m; `dog`, a dog on a lead at that distance. */
const party = (leader: number, at: ReadonlyArray<number>, dog?: number): Array<Member> => [
  ...at.map((m, k) => ({ id: leader + k, leader, away: m * m, person: true })),
  ...(dog === undefined ? [] : [{ id: leader + 50, leader, away: dog * dog, person: false }]),
]

test("outings: over the count, only parties wholly out of view go home, the farthest first, until the people out are within it", () => {
  const members = [
    ...party(100, [40, 41]),
    ...party(200, [110]),
    ...party(300, [130, 131]),
    // Out of view, but a follower and a dog are in view: they stay together.
    ...party(400, [150, 89]),
    ...party(500, [160], 89.5),
  ]
  assert.deepEqual(partiesHome(members, 8, 90), { home: new Set(), out: 8 })
  assert.deepEqual(partiesHome(members, 6, 90), { home: new Set([300]), out: 6 })
  assert.deepEqual(partiesHome(members, 5, 90), { home: new Set([300, 200]), out: 5 })
  assert.deepEqual(partiesHome(members, 0, 90), { home: new Set([300, 200]), out: 5 })
})

test("outings: followers whose leader has gone are no party to send home", () => {
  const orphan: Member = { id: 2, leader: 1, away: 120 * 120, person: true }
  assert.deepEqual(partiesHome([orphan], 0, 90), { home: new Set(), out: 1 })
})
