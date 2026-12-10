// The check graph.test.ts (round Monzone station) and graph.map-test.ts (every node) share.
import assert from "node:assert/strict"

import { graph } from "../index.ts"

/**
 * `graph.edgesAt` of each node in `nodes` is every edge reaching it by `graph.edges`' list: an edge
 * at both its ends, a then b (a self-loop twice), the edges in the list's order.
 */
export const assertEdgesAtLists = (nodes: ReadonlyArray<number>): void => {
  const listed = new Map(nodes.map((node) => [node, [] as Array<number>]))
  graph.edges.forEach(({ a, b }, edge) => {
    listed.get(a)?.push(edge)
    listed.get(b)?.push(edge)
  })
  for (const node of nodes) assert.deepEqual(graph.edgesAt(node), listed.get(node), `node ${node}`)
}
