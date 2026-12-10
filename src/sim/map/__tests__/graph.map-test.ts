import { test } from "node:test"

import { graph } from "../index.ts"
import { assertEdgesAtLists } from "./graph-checks.ts"

test("edgesAt lists each edge at both its ends, in edge order, for every node of the map", () => {
  assertEdgesAtLists(Array.from({ length: graph.nodeCount }, (_, node) => node))
})
