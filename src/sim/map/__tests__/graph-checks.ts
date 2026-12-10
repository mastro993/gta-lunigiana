// The check graph.test.ts (round Monzone station) and graph.map-test.ts (every node) share.
import assert from "node:assert/strict"

import { graph } from "../index.ts"

/**
 * `graph.edgesAt` of each node in `nodes` is every edge reaching it by the edges' ends (`edgeA`,
 * `edgeB`): an edge at both its ends, a then b (a self-loop twice), the edges in their order.
 */
export const assertEdgesAtLists = (nodes: ReadonlyArray<number>): void => {
  const listed = new Map(nodes.map((node) => [node, [] as Array<number>]))
  for (let edge = 0; edge < graph.edgeCount; edge++) {
    listed.get(graph.edgeA(edge))?.push(edge)
    listed.get(graph.edgeB(edge))?.push(edge)
  }
  for (const node of nodes) assert.deepEqual(graph.edgesAt(node), listed.get(node), `node ${node}`)
}
