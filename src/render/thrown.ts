/**
 * Where a chunk's build puts what lies in other chunks: a sink it throws away, which a piece can
 * tell from the chunk's own, and so leave out what only that sink would get (`cutStrips`
 * in render/lines).
 *
 * @module render/thrown
 */
import { emptySink, type Sink } from "./geometry.ts"

const marked = new WeakSet<Sink>()

/** An empty sink for what a chunk's build throws away. */
export const thrownSink = (): Sink => {
  const sink = emptySink()
  marked.add(sink)
  return sink
}

/** Whether `sink` is one a chunk's build throws away (`thrownSink`). */
export const isThrown = (sink: Sink): boolean => marked.has(sink)
