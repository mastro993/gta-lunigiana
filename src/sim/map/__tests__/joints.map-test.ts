import { test } from "node:test"

import { assertJoints } from "./joint-checks.ts"

// Map check (pnpm test:map), on Lunigiana (joints-cesena.map-test.ts and joints-l.map-test.ts check
// the others, each in its own process). Sarzana's part's two no rule clears (issue #20; the user's choice,
// after three rounds of fixes, to list them as known limits): the SS62 meets a junction pinned at
// the ground before its deck's clearance was fitted; and 1352409569 runs into its mouth beside the
// yard's tracks, whose core holds the cells under it at the rail's level. Via Alta's bore 106907873
// into 107843275, under the service road 378584357 at grade 2.5 m behind its south mouth, reads on
// its level since a road at grade stops over a tunnel's approach in front of its mouth (#24).
test("joints: on Lunigiana, a driver coming onto or off a bridge or a tunnel reads a car standing in its lane past the joint on its level", () => {
  assertJoints(
    [
      [308956561, 301036802],
      [1352409569, 1352409570],
    ],
    50_000,
  )
})
