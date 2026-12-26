import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { decodeTile } from "../sim/map/format/tile-file.ts"
import { tileKey } from "../sim/map/kinds.ts"
import { tileFromDisk } from "../sim/map/source.ts"
import { makeTileDecoder, type TileWorker } from "../tile-decoder.ts"
import type { TileParts } from "../tile-parts.ts"
import type { TileAnswer, TileRequest } from "../tile-worker.ts"

/** Workers that do nothing on their own: what the page asked of each, and how to answer or fail it. */
const fake = (t: TestContext, make?: () => TileWorker) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const warned = t.mock.method(console, "warn", () => {})
  const made: Array<TileWorker & { asked: Array<number>; ended: boolean }> = []
  const decode = makeTileDecoder(
    make ??
      (() => {
        const worker = {
          asked: [] as Array<number>,
          ended: false,
          onmessage: null,
          onmessageerror: null,
          onerror: null,
          postMessage: ({ id }: TileRequest) => void worker.asked.push(id),
          terminate: () => void (worker.ended = true),
        }
        made.push(worker)
        return worker
      }),
  )
  return {
    decode,
    made,
    warned: () => warned.mock.callCount(),
    wait: (ms: number) => t.mock.timers.tick(ms),
    answer: (data: TileAnswer) => {
      made[0]!.onmessage!.call(made[0] as unknown as Worker, { data } as MessageEvent)
    },
    fail: (how: "onerror" | "onmessageerror") => {
      made[0]![how]!.call(
        made[0] as unknown as Worker,
        new Event("error") as ErrorEvent & MessageEvent,
      )
    },
  }
}
const file = new Uint8Array(4)
const partsOf = (name: string) => ({ name }) as unknown as TileParts

test("no worker starts before the first tile, and one serves them all, each answer to the tile that asked for it", async (t) => {
  const worker = fake(t)
  assert.equal(worker.made.length, 0)
  const first = worker.decode(file),
    second = worker.decode(file)
  assert.equal(worker.made.length, 1)
  const [a, b] = worker.made[0]!.asked
  worker.answer({ id: b!, parts: partsOf("second") })
  worker.answer({ id: a!, parts: partsOf("first") })
  assert.deepEqual([await first, await second], [partsOf("first"), partsOf("second")])
  worker.wait(60_000)
  assert.equal(worker.made[0]!.ended, false, "an answered tile's time never runs out")
  assert.equal(worker.warned(), 0)
})

test("a file the worker cannot decode is the page's, and the worker goes on with the others", async (t) => {
  const worker = fake(t)
  const bad = worker.decode(file)
  worker.answer({ id: 0, error: "map: a tile file is version 13" })
  assert.equal(await bad, undefined)
  const good = worker.decode(file)
  worker.answer({ id: 1, parts: partsOf("good") })
  assert.deepEqual(await good, partsOf("good"))
  assert.equal(worker.made.length, 1)
})

test("a worker whose script does not load, that crashes, or whose answer cannot be read gives every tile back, and is asked no more", async (t) => {
  for (const how of ["onerror", "onmessageerror"] as const) {
    const worker = fake(t)
    const tiles = [worker.decode(file), worker.decode(file)]
    worker.fail(how)
    assert.deepEqual(await Promise.all(tiles), [undefined, undefined], how)
    assert.equal(worker.made[0]!.ended, true, "its memory goes")
    assert.equal(await worker.decode(file), undefined)
    assert.equal(worker.made[0]!.asked.length, 2, "asked no more")
    assert.equal(worker.made.length, 1, "and no other is started")
    assert.equal(worker.warned(), 1, "said once")
    t.mock.reset()
    t.mock.timers.reset()
  }
})

test("a worker that never answers gives every tile back after 5 s, and is ended; a late answer changes nothing", async (t) => {
  const worker = fake(t)
  const first = worker.decode(file)
  worker.wait(3000)
  const second = worker.decode(file)
  worker.wait(1999)
  assert.equal(worker.made[0]!.ended, false)
  worker.wait(1)
  assert.deepEqual(await Promise.all([first, second]), [undefined, undefined])
  assert.equal(worker.made[0]!.ended, true)
  worker.answer({ id: 0, parts: partsOf("late") })
  assert.equal(await first, undefined)
})

test("a browser with no workers, with none of modules, or that cannot post the file, leaves every tile to the page", async (t) => {
  const refuse = (error: Error) => () => {
    throw error
  }
  const cannotPost = {
    onmessage: null,
    onmessageerror: null,
    onerror: null,
    postMessage: refuse(new RangeError("Array buffer allocation failed")),
    terminate: () => {},
  }
  for (const make of [
    refuse(new ReferenceError("Worker is not defined")),
    refuse(new TypeError("Module scripts are not supported on DedicatedWorker")),
    () => cannotPost,
  ]) {
    const worker = fake(t, make)
    assert.equal(await worker.decode(file), undefined)
    assert.equal(await worker.decode(file), undefined)
    assert.equal(worker.warned(), 1)
    t.mock.reset()
    t.mock.timers.reset()
  }
})

test("the worker's own script answers a tile file with its parts, their arrays transferred, and one it cannot read with why", async (t) => {
  const answers: Array<{ data: TileAnswer; transfer: ReadonlyArray<ArrayBuffer> }> = []
  const scope = globalThis as unknown as {
    onmessage?: (event: { data: TileRequest }) => void
    postMessage?: (data: TileAnswer, transfer?: ReadonlyArray<ArrayBuffer>) => void
  }
  scope.postMessage = (data, transfer = []) => answers.push({ data, transfer })
  t.after(() => {
    delete scope.onmessage
    delete scope.postMessage
  })
  await import("../tile-worker.ts")
  const tile = tileFromDisk(tileKey(0, 0))
  scope.onmessage!({ data: { id: 7, file: tile } })
  scope.onmessage!({ data: { id: 8, file: new TextEncoder().encode('{"version":3}\n') } })
  const [good, bad] = answers
  assert.ok("parts" in good!.data && good!.data.id === 7)
  assert.equal(good!.data.parts.rest.hash, decodeTile(tile).hash)
  // Every typed array crosses by transfer: one left out would be copied on the page, its bytes there twice.
  const held = new Set<ArrayBufferLike>()
  JSON.stringify(good!.data, (_, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v
    held.add(v.buffer)
    return undefined
  })
  assert.deepEqual(new Set(good!.transfer), held)
  assert.ok("error" in bad!.data && bad!.data.id === 8)
  assert.match(bad!.data.error, /version 3/)
})
