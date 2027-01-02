// The worker of material-code.long-test.ts: the material codes the builders give round a spot, with the palette as it is, or
// with every colour in it changed before a builder reads one.
import { parentPort, workerData } from "node:worker_threads"

import { PALETTE } from "../palette.ts"

/** What the worker draws: a spot, and whether it changes the palette first. */
export interface Scope {
  readonly spot: { readonly x: number; readonly y: number }
  readonly reach: number
  readonly repaint: boolean
}
/** What it answers: the codes and the colours of every vertex drawn. */
export interface Drawn {
  readonly codes: ReadonlyArray<number>
  readonly colours: ReadonlyArray<number>
}

const { spot, reach, repaint } = workerData as Scope
// Two colours that were apart stay apart.
if (repaint)
  for (const name of Object.keys(PALETTE) as Array<keyof typeof PALETTE>)
    (PALETTE as Record<string, number>)[name] = PALETTE[name] ^ 0x2b4d17

// The builders make their tables of colours as they load.
const { wholeBuild } = await import("./chunk-cut.ts")
const { chunkOf } = await import("../chunks.ts")
const { emptySink } = await import("../geometry.ts")
const { terrainChunk } = await import("../terrain.ts")
const { vectorsAround } = await import("../testing.ts")
const { VARIANTS } = await import("../tree-models.ts")

const sink = emptySink(),
  codes: Array<number> = [],
  colours: Array<number> = []
const near = ({ pts }: { readonly pts: ReadonlyArray<number> }) =>
  pts.some(
    (x, k) => k % 2 === 0 && Math.abs(x - spot.x) < reach && Math.abs(pts[k + 1]! - spot.y) < reach,
  )
for (const piece of wholeBuild(vectorsAround([spot], reach)).pieces.filter(near))
  piece.draw(() => sink, 0, Math.max(0, piece.pts.length / 2 - 2))
const read = (from: ArrayLike<number>, to: Array<number>) => {
  for (let k = 0; k < from.length; k++) to.push(from[k]!)
}
for (const { code, color } of [sink.solid, sink.buried, sink.decal]) {
  read(code, codes)
  read(color, colours)
}
for (const { attributes } of [
  terrainChunk(chunkOf(spot.x, spot.y)),
  ...Object.values(VARIANTS).flatMap((variants) => variants.map(({ model }) => model)),
]) {
  read(attributes["code"]!.array, codes)
  read(attributes["color"]!.array, colours)
}
// oxlint-disable-next-line unicorn/require-post-message-target-origin
parentPort!.postMessage({ codes, colours } satisfies Drawn)
