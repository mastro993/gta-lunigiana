/**
 * A road graph's node and edge as the objects its tests read, built when asked (the graph holds
 * typed arrays, `graph` in `../index.ts`).
 *
 * @module graph-at
 */
import { graph } from "../index.ts"

/** Node `node` as a point, m. */
export const nodeAt = (node: number): { readonly x: number; readonly y: number } => ({
  x: graph.nodeX(node),
  y: graph.nodeY(node),
})

/** Edge `edge`'s nodes, its index into `MAP.roads` and its length, m. */
export const edgeAt = (
  edge: number,
): { readonly a: number; readonly b: number; readonly road: number; readonly length: number } => ({
  a: graph.edgeA(edge),
  b: graph.edgeB(edge),
  road: graph.edgeRoad(edge),
  length: graph.edgeLength(edge),
})

/** Every node as a point, m, in node order. */
export const allNodes = (): Array<{ readonly x: number; readonly y: number }> =>
  Array.from({ length: graph.nodeCount }, (_, node) => nodeAt(node))

/** The first node at exactly (x, y), or -1. */
export const nodeIndexAt = (x: number, y: number): number => {
  for (let node = 0; node < graph.nodeCount; node++)
    if (graph.nodeX(node) === x && graph.nodeY(node) === y) return node
  return -1
}
