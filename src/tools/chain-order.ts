// The order the road and rail profiles are fitted in: each chain from the levels the ones before it
// set at their shared nodes.
import type { Linear, Link } from "./chains.ts"

/** A binary min-heap of integers. */
const minHeap = () => {
  const items: Array<number> = []
  return {
    push(n: number) {
      let k = items.length
      items.push(n)
      while (k > 0) {
        const up = (k - 1) >> 1
        if (items[up]! <= n) break
        items[k] = items[up]!
        k = up
      }
      items[k] = n
    },
    /** The least item, removed; undefined when empty. */
    pop(): number | undefined {
      const top = items[0],
        last = items.pop()
      if (last === undefined || items.length === 0) return top
      let k = 0
      for (;;) {
        const l = 2 * k + 1
        if (l >= items.length) break
        const m = l + 1 < items.length && items[l + 1]! < items[l]! ? l + 1 : l
        if (items[m]! >= last) break
        items[k] = items[m]!
        k = m
      }
      items[k] = last
      return top
    },
  }
}

/**
 * Chains in profiling order: next the longest one touching a node an earlier chain set, else the
 * longest left. Elevations spread along the network from where it is already pinned, so a short
 * link is not pinned at both ends by chains fitted apart (a lane between two levels would get a
 * straight line far over its grade limit). `nodeZ.order` is read as it grows: the ids in the order
 * the chains profiled so far first set them.
 */
export function* grownChains<T extends Linear>(
  chains: ReadonlyArray<ReadonlyArray<Link<T>>>,
  nodeZ: { readonly order: ReadonlyArray<string> },
): Generator<ReadonlyArray<Link<T>>> {
  // The chains through each node id; a chain touches once any of its ids is set, and stays so.
  const through = new Map<string, Array<number>>()
  chains.forEach((c, i) => {
    for (const { item } of c)
      for (const v of item.pts) {
        if (v.id === undefined) continue
        const list = through.get(v.id)
        if (list === undefined) through.set(v.id, [i])
        else if (list.at(-1) !== i) list.push(i)
      }
  })
  const used = new Uint8Array(chains.length),
    touching = new Uint8Array(chains.length),
    ready = minHeap()
  let seen = 0,
    first = 0
  for (let n = 0; n < chains.length; n++) {
    // The elevations set since the last chain (by it, or between passes) make more chains touch.
    for (; seen < nodeZ.order.length; seen++)
      for (const i of through.get(nodeZ.order[seen]!) ?? [])
        if (touching[i] === 0) {
          touching[i] = 1
          ready.push(i)
        }
    let next = ready.pop()
    while (next !== undefined && used[next] === 1) next = ready.pop()
    if (next === undefined) {
      while (used[first] === 1) first++
      next = first
    }
    used[next] = 1
    yield chains[next]!
  }
}
