import { TILE, tileKey } from "../../sim/map/kinds.ts"
// What the coast's map tests (coast-sea.map-test.ts, coast-shore.map-test.ts) both read off the
// shipped map: the window of tiles round the coast they read (`coastWindow`), where a line ends, and
// the water that ends in the sea.
import { MAP_URL } from "../../sim/map/source.ts"
import { type JoinedMap, type MapWindow, readMapWindow } from "../map-file.ts"
import { inAreas } from "../water-areas.ts"

/**
 * The coast's window, m: the nine tiles (x −14000…−8000 by y −16000…−10000; the map ends at y
 * −15000) holding the Punta Bianca cliffs under Montemarcello, the Magra's mouth between Bocca di
 * Magra and Fiumaretta, the sand of Marinella di Sarzana and Luni Mare, and the sea off them; the
 * checks of issue #13 (the sea, the beaches, the piers, the Magra's mouth) read these and no other.
 */
export const COAST = { minX: -14000, minY: -16000, maxX: -8000, maxY: -10000 } as const

/** The keys of the tiles of `COAST`. */
export const COAST_TILES: ReadonlyArray<string> = [-8, -7, -6].flatMap((j) =>
  [-7, -6, -5].map((i) => tileKey(i, j)),
)

/** Whether (x, y) lies in `COAST`, `inset` m or more from its edge. */
export const inCoast = ({ x, y }: { readonly x: number; readonly y: number }, inset = 0): boolean =>
  x >= COAST.minX + inset &&
  x <= COAST.maxX - inset &&
  y >= COAST.minY + inset &&
  y <= COAST.maxY - inset

/** The middle of each tile of `COAST_TILES`: `vectorsAround` them, 999 m round, reads those tiles and no other. */
export const COAST_SPOTS: ReadonlyArray<{ readonly x: number; readonly y: number }> =
  COAST_TILES.map((key) => {
    const [i, j] = key.split("_").map(Number) as [number, number]
    return { x: (i + 0.5) * TILE, y: (j + 0.5) * TILE }
  })

let window: MapWindow | undefined
/** The shipped map's tiles of `COAST` joined (`readMapWindow`), read once per process. */
export const coastWindow = (): MapWindow => (window ??= readMapWindow(MAP_URL, COAST_TILES))

/** The point `by` m on past the last vertex of the flat line `pts`, along its last segment. */
export const pastEnd = (pts: ReadonlyArray<number>, by: number): { x: number; y: number } => {
  const n = pts.length / 2,
    x = pts[2 * n - 2]!,
    y = pts[2 * n - 1]!,
    dx = x - pts[2 * n - 4]!,
    dy = y - pts[2 * n - 3]!,
    d = Math.hypot(dx, dy)
  return { x: x + (dx / d) * by, y: y + (dy / d) * by }
}

/** The pieces of `map`'s water that end in the sea: 1 m on past each one's last vertex lies in it. */
export const intoSea = (map: JoinedMap): JoinedMap["water"] => {
  const sea = inAreas(map.areas, (kind) => kind === "sea")
  return map.water.filter((w) => {
    const p = pastEnd(w.pts, 1)
    return sea(p.x, p.y)
  })
}
