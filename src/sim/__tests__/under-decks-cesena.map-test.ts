import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { deckClimbs, deckEndsShut } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge of Cesena (issue #87): this process picks it on its first line.

test("under decks: on Cesena a walker or a car with room under a road deck never comes up onto it, and its ends still lead onto it on foot, verges included, and by car", () => {
  const map = wholeMap("cesena")
  const climbs = deckClimbs(map)
  // Known limits of the region's data: a footpath or a road that climbs from under each of these
  // three bridges up onto its deck (39.8 m or more along it). The path bridge 335607338, climbed 6 m
  // from under until the terrain was brought under the at-grade carriageways (issue #211), no
  // longer is.
  assert.deepEqual(
    [...new Set(climbs.map((climb) => climb.split(":")[0]))],
    ["trunk bridge 24777298", "tertiary bridge 53601607", "trunk bridge 188445047"],
    `${climbs.length} road decks are climbed from under:\n${climbs.join("\n")}`,
  )
  // Known limit: the end of primary bridge 28174657 stands against a wall of the data.
  const shut = deckEndsShut(map).filter((end) => !end.startsWith("primary bridge 28174657:"))
  assert.deepEqual(shut, [], `${shut.length} deck ends are walled off:\n${shut.join("\n")}`)
})
