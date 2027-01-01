import assert from "node:assert/strict"
import { test } from "node:test"

import { formed } from "../sky/__tests__/crown-forms.ts"
import type { Age } from "../tree-growth.ts"
import { VARIANTS } from "../tree-models.ts"
import { KINDS, type TreeKind } from "../tree-species.ts"
import { leavesOf, longestEdge } from "./outlines.ts"

/** The longest straight edge a crown's outline may show, m: a young one is a single tall lobe, and a poplar a spire two and a half times as tall as wide. */
const mostOf = (kind: TreeKind, age: Age): number =>
  kind === "poplar" ? 1.8 : age === "young" ? 1.25 : 1.2

// Each crown 3 m from its trunk to its rim: nine in ten in the wood at (−1300, 8700) reach no further (2027-01-01), and a wider
// one's edges grow with it. The polyhedra #334 replaced showed edges of 2.1 to 4 m. The conifers keep their tiers' straight sides.
for (const kind of KINDS) {
  if (kind === "conifer") continue
  test(`tree outlines: from 8 headings a grown ${kind}'s crown in leaf shows no straight edge over ${mostOf(kind, "grown")} m, nor a young one's over ${mostOf(kind, "young")} m`, () => {
    for (const [k, { age, model, aspect }] of VARIANTS[kind].entries()) {
      const edge = longestEdge(leavesOf(model, 3, aspect, formed(kind)))
      assert.ok(edge <= mostOf(kind, age), `${kind} ${k} (${age}): ${edge.toFixed(3)} m`)
    }
  })
}
