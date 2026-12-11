import "../../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { Keyboard } from "@typeonce/ritmo-browser"

import { makeRuntime, setup } from "../../index.ts"
import { graph, MAP } from "../../map/index.ts"
import { bindings, Game, KeyboardInput } from "../../schema.ts"
import { pasture, readyPastures } from "../farms.ts"

// This process loads Cesena, picked on its first line.

/** The nodes `graph` reads while `run` goes on: what an index over the edges costs, and what a query adds. */
const nodeReads = (run: () => void): number => {
  let reads = 0
  const edgeA = graph.edgeA.bind(graph)
  graph.edgeA = (edge) => (reads++, edgeA(edge))
  try {
    run()
  } finally {
    graph.edgeA = edgeA
  }
  return reads
}

test("the host's `readyPastures` builds the pastures' road index, so the first rural step of play does not", () => {
  const made = makeRuntime({
    seed: 1,
    services: Game.Runtime.services(
      Game.Runtime.service(KeyboardInput, Keyboard.scripted(bindings, [])),
    ),
  })
  assert.ok(made.ok)
  assert.ok(made.value.tick(setup).ok)
  readyPastures()
  const { x, y } = MAP.spawns.player
  const ask = () => {
    for (let dx = -1500; dx <= 1500; dx += 25)
      for (let dy = -1500; dy <= 1500; dy += 25) pasture(x + dx, y + dy)
  }
  // The same asks twice: the first pays for the index too if `readyPastures` left it out, the second cannot.
  const first = nodeReads(ask),
    second = nodeReads(ask)
  assert.ok(second > 0, "the asks reach the road index")
  assert.ok(
    first - second < graph.edgeCount / 2,
    `the first asks read ${first - second} more nodes than the second, for ${graph.edgeCount} edges`,
  )
})
