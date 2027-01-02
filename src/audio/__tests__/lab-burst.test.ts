import assert from "node:assert/strict"
import { test } from "node:test"

import { makeBurst } from "../lab-burst.ts"

/** A burst on a clock the test sets, its speaker ready when the test says: the times its rounds fired, s. */
const rig = () => {
  // The speaker's clock has run a while when a page's first burst is held.
  let time = 5,
    load = () => {}
  const loading = new Promise<void>((resolve) => {
    load = resolve
  })
  const burst = makeBurst({ now: () => time, ready: () => loading }),
    rounds: Array<number> = []
  return {
    burst,
    rounds,
    hold: () =>
      burst.hold(() => {
        rounds.push(Number((time - 5).toFixed(3)))
        return 0.075
      }),
    load: async () => {
      load()
      await loading
    },
    /** The clock runs on to `to` s with no frame. */
    stall: (to: number) => {
      time = 5 + to
    },
    /** Ticks every 16 ms, as a display's frames, up to `to` s. */
    run: (to: number) => {
      for (; time - 5 < to; time += 0.016) burst.tick()
    },
  }
}

// Regression: the second round came 50 ms early, a double shot.
test("a held burst fires one round, then one every interval, at its rate over uneven frames", async () => {
  const { hold, load, run, rounds } = rig()
  hold()
  await load()
  run(3)
  assert.equal(rounds[0], 0)
  const gaps = rounds.slice(1).map((at, i) => at - rounds[i]!)
  assert.ok(Math.min(...gaps) > 0.06 && Math.max(...gaps) < 0.09, `${Math.min(...gaps)}`)
  assert.equal(rounds.length, 40, "800 rounds a minute for 3 s")
})

// Regression: the rounds due while the shots loaded all fired at once when they had.
test("a burst held before the speaker is ready starts with one round once it is, and one released before fires none", async () => {
  const early = rig()
  early.hold()
  early.run(1)
  assert.deepEqual(early.rounds, [])
  await early.load()
  early.run(1.06)
  assert.equal(early.rounds.length, 1)

  const released = rig()
  released.hold()
  released.burst.release()
  await released.load()
  released.run(1)
  assert.deepEqual(released.rounds, [])
})

test("a burst after a stall drops the rounds it missed", async () => {
  const { burst, hold, load, run, stall, rounds } = rig()
  hold()
  await load()
  run(0.1)
  const before = rounds.length
  stall(1)
  burst.tick()
  burst.tick()
  assert.equal(rounds.length, before + 1, "one round for the second away")
  run(1.1)
  assert.equal(rounds.length, before + 2, "the next an interval on")
})
