import { fromLocal, type V } from "../geometry.ts"
import type { Osm, Tags } from "../osm.ts"

/** An OSM extract with one two-node way per tag set, along y = 10 · its index. */
export const osmOf = (ways: ReadonlyArray<Tags>): Osm => {
  const nodes: Osm["nodes"] = new Map(),
    out: Osm["ways"] = new Map()
  ways.forEach((tags, k) => {
    for (const end of [0, 1]) {
      const [lat, lon] = fromLocal(end * 50, k * 10)
      nodes.set(`${k}:${end}`, { id: `${k}:${end}`, lat, lon, tags: {} })
    }
    out.set(`${k + 1}`, { id: `${k + 1}`, nds: [`${k}:0`, `${k}:1`], tags })
  })
  return { nodes, ways: out, relations: new Map() }
}
/** No clip: each way whole. */
export const whole = (pts: ReadonlyArray<V>) => [{ pts: [...pts], from: 0 }]
