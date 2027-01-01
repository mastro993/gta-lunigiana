// The upstream areas along the water (catchment.ts), worked out in a process of its own: the flood
// and the routing read the uncarved grid and the water as first settled alone, and nothing reads
// them before the map is put together, so the build raises its walls and trees meanwhile
// (build-terrain.ts). Started by `aside` with the grid's lattice, the runs its file holds and the
// catchments' other arguments, the grid's file its descriptor 3 (double-file.ts).
import type { Drainage } from "./build-terrain.ts"
import { catchments } from "./catchment.ts"
import { heldFile } from "./double-file.ts"
import { answer, asked } from "./programs.ts"

const { lattice, written, wp, streams, land, inflows, beyond } = asked().input as Drainage
const z = heldFile(3, written).whole(lattice.cols * lattice.rows)
answer(catchments({ ...lattice, z }, wp, streams, land, inflows, beyond))
