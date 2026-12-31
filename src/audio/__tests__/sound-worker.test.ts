import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import type { WorkerSound } from "../sound-worker.ts"
import { same, withWorker } from "./sound-worker.ts"

test("the sound worker answers a sound whose render throws with no samples, and renders the rest as the page does, bit for bit", () =>
  // At 8 kHz, for speed; every voice, call, blast and thunder at the devices' rates is in the long test.
  withWorker(async (ask) => {
    const broken = { kind: "talk" } as WorkerSound
    assert.deepEqual(await ask({ id: 99, rate: 8000, sound: broken }), { id: 99 })
    await same(
      ask,
      [
        {
          kind: "talk",
          speaker: { voice: 0.5, age: "kid", female: false },
          line: { text: "ciao", words: [["tʃ", "ˈa", "o"]], tune: "exclaim" },
        },
        { kind: "yelp", size: 1 },
        { kind: "hiss", size: 1 },
        { kind: "thunder", distance: 6000, ears: 1.6, bolt: false, seed: 4, celsius: 15 },
      ],
      8000,
    )
  }))

test("the speaker names the worker's script by a literal URL, which the build turns into a hashed file", () => {
  // Vite bundles a worker only where `new Worker(new URL("…", import.meta.url), …)` is written out; any other way of naming the
  // script leaves the built page asking for a .ts file that is not there.
  const speaker = readFileSync(new URL("../speaker.ts", import.meta.url), "utf8")
  assert.match(speaker, /new Worker\(new URL\("\.\/sound-worker\.ts", import\.meta\.url\)/)
})
