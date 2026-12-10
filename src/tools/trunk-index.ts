// The trees' trunks as points to query, for the spawn and clearance checks (spawns.ts).
import { staticPoints } from "./spatial-index.ts"

/**
 * The trees of `parts` (each flat (x, y, scale) triples) indexed as points, each part on its own (the
 * build holds its trees a tile's at a time and never merges them), which the clearance checks make
 * their TRUNK squares round on query, as `wallsNear` does in the game: a segment per trunk edge would
 * take gigabytes at a million trees. One index serves every clearance (its query is never nested);
 * its visits come in no set order, as a clearance asks whether a trunk is near, not which.
 */
export const trunkIndex = (parts: ReadonlyArray<ArrayLike<number>>) => {
  let out: (x: number, y: number) => void = () => {}
  const indexed = parts.flatMap((trees) => {
    const count = Math.floor(trees.length / 3)
    if (count === 0) return []
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    for (let i = 0; i < count; i++) {
      box.x0 = Math.min(box.x0, trees[3 * i]!)
      box.x1 = Math.max(box.x1, trees[3 * i]!)
      box.y0 = Math.min(box.y0, trees[3 * i + 1]!)
      box.y1 = Math.max(box.y1, trees[3 * i + 1]!)
    }
    return [
      {
        box,
        at: staticPoints(trees, 3, 16),
        each: (i: number) => out(trees[3 * i]!, trees[3 * i + 1]!),
      },
    ]
  })
  return {
    /** Calls `visit` with the (x, y) of every tree in the box, and of others near it. */
    near: (
      minX: number,
      minY: number,
      maxX: number,
      maxY: number,
      visit: (x: number, y: number) => void,
    ) => {
      out = visit
      for (const { box, at, each } of indexed)
        if (minX <= box.x1 && maxX >= box.x0 && minY <= box.y1 && maxY >= box.y0)
          at(minX, minY, maxX, maxY, each)
    },
  }
}
