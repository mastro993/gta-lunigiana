import assert from "node:assert/strict"
import { test } from "node:test"

import { Random } from "@typeonce/ritmo-math"

import { daysFromCivil } from "../../sky/calendar.ts"
import { activityShares, drawActivity, lateAt } from "../activities.ts"
import { randomGroup, randomParty } from "../parties.ts"

const WORKING = daysFromCivil(2026, 10, 22),
  SATURDAY = daysFromCivil(2026, 10, 24),
  HOLIDAY = daysFromCivil(2026, 10, 25)
const at = (day: number, hour: number) => ({ day, second: hour * 3600 })

test("activities: a third of the parties out run errands in the shops' hours, half go to a bar or a square of an evening, and from midnight to the morning's shops everyone walks", () => {
  const shares = (day: number, hour: number) => activityShares(at(day, hour))
  assert.deepEqual(shares(WORKING, 10), { errand: 0.3, evening: 0 })
  assert.deepEqual(shares(SATURDAY, 12), { errand: 0.3, evening: 0 })
  assert.deepEqual(shares(WORKING, 8), { errand: 0, evening: 0 }, "08:00: not open yet")
  assert.deepEqual(shares(WORKING, 14), { errand: 0, evening: 0 }, "shut for lunch")
  assert.deepEqual(shares(WORKING, 18.5), { errand: 0.3, evening: 0.5 })
  assert.deepEqual(shares(WORKING, 22), { errand: 0, evening: 0.5 })
  assert.deepEqual(shares(WORKING, 3), { errand: 0, evening: 0 })
  assert.deepEqual(shares(HOLIDAY, 11), { errand: 0, evening: 0 }, "shut on a holiday")
  assert.deepEqual(shares(HOLIDAY, 21), { errand: 0, evening: 0.5 })
  const random = Random.make(1)
  const drawn = Array.from({ length: 10000 }, () => drawActivity(random, at(WORKING, 19)))
  const count = (a: string) => drawn.filter((d) => d === a).length / drawn.length
  assert.ok(Math.abs(count("errand") - 0.3) < 0.02 && Math.abs(count("evening") - 0.5) < 0.02)
  // At an hour when everyone walks no draw is made, so the parties drawn then are as they were.
  const a = Random.make(7),
    b = Random.make(7)
  assert.equal(drawActivity(a, at(WORKING, 8)), "walk")
  assert.equal(a.next(), b.next())
})

test("activities: late at night, from 22:00 to 06:00, only adults are out, alone, in pairs or walking a dog; an evening's friends are 2 to 4", () => {
  assert.ok(lateAt(at(WORKING, 22)) && lateAt(at(WORKING, 3)) && lateAt(at(WORKING, 5.9)))
  assert.ok(!lateAt(at(WORKING, 21.9)) && !lateAt(at(WORKING, 6)) && !lateAt(at(WORKING, 12)))
  const random = Random.make(2)
  const late = Array.from({ length: 5000 }, () => randomParty(random, true))
  for (const p of late) {
    const looks = [p.leader, ...p.people.map((f) => f.look)]
    assert.ok(
      looks.every((l) => l.age === "adult"),
      "adults only",
    )
    assert.equal(p.talk, undefined, "nobody stops on a doorstep")
  }
  assert.ok(late.some((p) => p.people.length === 1) && late.some((p) => p.dog !== undefined))
  const day = Array.from({ length: 5000 }, () => randomParty(random, false))
  assert.ok(day.some((p) => p.leader.age === "elder") && day.some((p) => p.talk !== undefined))
  for (const late of [false, true]) {
    const groups = Array.from({ length: 2000 }, () => randomGroup(random, late))
    const sizes = new Set(groups.map((g) => 1 + g.talk!.looks.length))
    assert.deepEqual(
      [...sizes].sort((a, b) => a - b),
      [2, 3, 4],
    )
    for (const g of groups) {
      assert.ok(g.people.length === 0 && g.dog === undefined, "friends follow nobody")
      assert.ok(g.talk!.seconds >= 300 && g.talk!.seconds <= 1200)
    }
    const elders = groups
      .flatMap((g) => [g.leader, ...g.talk!.looks])
      .filter((l) => l.age === "elder")
    assert.equal(elders.length > 0, !late, late ? "no elder late at night" : "elders of an evening")
  }
})
