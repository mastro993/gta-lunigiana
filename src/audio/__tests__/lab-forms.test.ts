import assert from "node:assert/strict"
import { test } from "node:test"

import { drawn, HELD, OPTIONS, PLAYED, soundOf } from "../lab-forms.ts"

// Regression: the readout, read every frame, drew from the shots' picker, so takes came twice running.
test("the gunshot's readout draws no take: shots played between its reads never repeat one", () => {
  const form = { kind: "gunshot", gun: "motosega42" } as const,
    takes: Array<number> = []
  for (let i = 0; i < 200; i++) {
    assert.deepEqual(soundOf(form), soundOf(form))
    const shot = drawn(soundOf(form))
    assert.ok(shot.kind === "gunshot")
    takes.push(shot.take)
  }
  assert.ok(takes.every((take, i) => i === 0 || take !== takes[i - 1]))
})

// Regression: the break panel's menu for `what` was empty, and Play threw.
test("every menu on the audition page offers the value it starts with", () => {
  for (const defaults of [...Object.values(HELD), ...Object.values(PLAYED)])
    for (const [name, value] of Object.entries(defaults))
      if (name !== "kind" && typeof value === "string") {
        const options = OPTIONS[`${defaults.kind}.${name}`] ?? OPTIONS[name]
        assert.ok(options?.includes(value), `${defaults.kind}.${name}`)
      }
})
