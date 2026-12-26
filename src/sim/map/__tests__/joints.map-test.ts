import { test } from "node:test"

import { assertJoints } from "./joint-checks.ts"

// Map check (pnpm test:map), on Lunigiana (joints-cesena.map-test.ts and joints-l.map-test.ts check
// the others, each in its own process). Via Alta's bore 106907873
// into 107843275, under the service road 378584357 at grade 2.5 m behind its south mouth, reads on
// its level since a road at grade stops over a tunnel's approach in front of its mouth (#24).
test("joints: on Lunigiana, a driver coming onto or off a bridge or a tunnel reads a car standing in its lane past the joint on its level", () => {
  assertJoints(50_000)
})
