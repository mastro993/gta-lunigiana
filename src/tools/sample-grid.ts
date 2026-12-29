// A share of the uncarved grid's tiles (build-grid.ts, `uncarvedGrid`), sampled in a thread of its
// own from the DTM in shared memory, into the grid's file, whose descriptor the threads share.
// Answers which of the file's runs it wrote.
import { parentPort, workerData } from "node:worker_threads"

import { type Sampling, sampleTiles } from "./build-grid.ts"
import { heldFile } from "./double-file.ts"
import { openDem } from "./dtm.ts"

const { dem, fd, tiles } = workerData as Sampling
const file = heldFile(fd, new Uint8Array(1 << 16))
sampleTiles(openDem(dem), file, tiles)
// oxlint-disable-next-line unicorn/require-post-message-target-origin
parentPort!.postMessage(file.written())
