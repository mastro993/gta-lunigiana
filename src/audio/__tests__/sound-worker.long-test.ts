import assert from "node:assert/strict"
import { test } from "node:test"

import type { Surface } from "../../sim/map/surface.ts"
import { SITUATIONS, SPEAKERS } from "../speech/__tests__/speakers.ts"
import { lineFor } from "../speech/index.ts"
import { seeded } from "../synth/crash/dsp.ts"
import { same, withWorker } from "./sound-worker.ts"

const SURFACES = Object.keys({
  asphalt: true,
  stone: true,
  gravel: true,
  dirt: true,
  sand: true,
  grass: true,
  leaves: true,
} satisfies Record<Surface, true>) as ReadonlyArray<Surface>
/** The usual devices' rates, Hz (one over 48 kHz renders at 48 kHz, `renderRate`). */
const RATES = [48000, 44100] as const

for (const rate of RATES) {
  test(`every speaker's line in every situation is the page's from the sound worker (${rate} Hz)`, () => {
    const draw = seeded(9)
    return withWorker((ask) =>
      same(
        ask,
        SITUATIONS.flatMap((situation) =>
          SPEAKERS.flatMap((speaker) =>
            [1, 2].map(() => ({ kind: "talk", speaker, line: lineFor(situation, draw) }) as const),
          ),
        ),
        rate,
      ),
    )
  })

  test(`every animal's call is the page's from the sound worker (${rate} Hz)`, () =>
    withWorker((ask) =>
      same(
        ask,
        [0.85, 1, 1.15].flatMap((size) => [
          ...(["moo", "grunt", "squeal", "yelp", "hiss"] as const).map((kind) => ({ kind, size })),
          { kind: "meow", size, yowl: false } as const,
          { kind: "meow", size, yowl: true } as const,
        ]),
        rate,
      ),
    ))

  test(`every blast is the page's from the sound worker, on each ground (${rate} Hz)`, () =>
    withWorker((ask) =>
      same(
        ask,
        SURFACES.flatMap((surface) =>
          [1, 2, 3].map(() => ({ kind: "explosion", surface }) as const),
        ),
        rate,
      ),
    ))

  test(`every thunder is the page's from the sound worker, near and far, from a plain and a ridge (${rate} Hz)`, () =>
    withWorker((ask) =>
      same(
        ask,
        [30, 300, 990, 1010, 4000, 12000].flatMap((distance, i) =>
          [1.6, 900].flatMap((ears) =>
            [true, false].map(
              (bolt) =>
                ({ kind: "thunder", distance, ears, bolt, seed: 100 + i, celsius: 15 }) as const,
            ),
          ),
        ),
        rate,
      ),
    ))
}

test("the sound worker warms up and says it is ready, with no samples", () =>
  withWorker(async (ask) => {
    assert.deepEqual(await ask({ id: 0, rate: 48000 }), { id: 0 })
  }))
