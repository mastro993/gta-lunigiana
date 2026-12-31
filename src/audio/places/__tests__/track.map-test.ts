import { test } from "node:test"

import { LINES } from "../../../sim/rail/lines.ts"
import { checkSwitches } from "./track-checks.ts"

// Map check (pnpm test:map): every line of the map, end to end; track.test.ts checks the line by
// Monzone station.
test("the rails clack along every line, end to end, only at its switches, where a loop or siding the line does not run on meets it: the track is long welded rail", () => {
  for (const line of LINES) checkSwitches(line.index, -100, line.length + 100)
})
