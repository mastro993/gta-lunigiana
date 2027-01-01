// The check of a river's forks over a whole built map, which Lunigiana's and Cesena's map tests run.
import type { Water } from "../index.ts"

/** The share of the river, and the km², the land along the arms may add to what left the fork. */
const BESIDE = 0.05,
  LAND = 1

/**
 * The forks of `water` whose arms all meet again, and a line for each whose arms carry more, before
 * another stream meets them, than the river brings to it: those that start where a stream ends, and
 * a river running on past one that starts on it.
 */
export const forkShares = (
  water: ReadonlyArray<Pick<Water, "id" | "pts" | "area">>,
): { readonly forks: number; readonly over: ReadonlyArray<string> } => {
  const at = new Map<string, Array<{ readonly of: number; readonly k: number }>>()
  const key = (pts: ArrayLike<number>, k: number) => `${pts[2 * k]},${pts[2 * k + 1]}`
  water.forEach(({ pts, area }, of) => {
    for (let k = 0; k < area.length; k++) {
      const here = at.get(key(pts, k))
      if (here === undefined) at.set(key(pts, k), [{ of, k }])
      else here.push({ of, k })
    }
  })
  /** The pieces the one of index `of` runs on down, itself the first. */
  const down = (of: number): Set<number> => {
    const all = new Set([of])
    for (const piece of all) {
      const { pts, area } = water[piece]!
      for (const next of at.get(key(pts, area.length - 1))!)
        if (next.k < water[next.of]!.area.length - 1) all.add(next.of)
    }
    return all
  }
  let forks = 0
  const over: Array<string> = []
  for (const here of at.values()) {
    const into = here.filter(({ k }) => k > 0),
      arms = here.filter(({ of, k }) => k < water[of]!.area.length - 1)
    if (into.length === 0 || arms.length < 2) continue
    const downs = arms.map(({ of }) => down(of))
    if (![...downs[0]!].some((piece) => downs.every((d) => d.has(piece)))) continue
    forks++
    const brought = into.reduce((sum, { of, k }) => sum + water[of]!.area[k - 1]!, 0)
    const carried = arms.reduce((sum, { of, k }) => {
      const { pts, area } = water[of]!
      let last = k + 1
      while (last < area.length - 1 && at.get(key(pts, last))!.length === 1) last++
      return sum + area[last - 1 > k ? last - 1 : last]!
    }, 0)
    if (carried > brought * (1 + BESIDE) + LAND)
      over.push(
        `${arms.map(({ of }) => water[of]!.id).join(" and ")} carry ${carried.toFixed(1)} km² of ${brought.toFixed(1)}`,
      )
  }
  return { forks, over }
}
