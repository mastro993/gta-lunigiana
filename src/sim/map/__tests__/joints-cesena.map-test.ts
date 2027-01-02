import "./use-cesena.ts"
import { test } from "node:test"

import { assertJoints } from "./joint-checks.ts"

// Map check (pnpm test:map), on Cesena: this process picks it on its first line
// (joints.map-test.ts checks Lunigiana).

test("joints: on Cesena, a driver coming onto or off a bridge or a tunnel reads a car standing in its lane past the joint on its level", () => {
  // Known limit: the service road forks off the end of the trunk's deck, down 18%, and the arc to a car 12 m down it runs on
  // over the other deck there, 0.9 m off the service road's line; a metre nearer, the driver sees it.
  assertJoints(10_000, ["trunk 24777298 onto service 1278759321 "])
})
