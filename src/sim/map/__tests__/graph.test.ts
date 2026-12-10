import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { allNodes } from "./graph-at.ts"
import { assertEdgesAtLists } from "./graph-checks.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }

test("edgesAt lists each edge at both its ends, in edge order, for the nodes within 1.5 km of Monzone station", () => {
  const near = allNodes().flatMap((n, i) =>
    Ops.hypot(n.x - STATION.x, n.y - STATION.y) < 1500 ? [i] : [],
  )
  assertEdgesAtLists(near)
})
