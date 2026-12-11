// Upstream catchment areas for the map build: the 4 m grid with the water burned in, filled
// (priority-flood + epsilon, Barnes et al. 2014), routed D8 and accumulated, read at every sample
// of each water profile.
import { collect } from "./collect.ts"
import type { Profile } from "./profile-fit.ts"
import { anchorNode, type Grid } from "./terrain.ts"

/** How far (m) the water's samples are burned under the terrain, so D8 follows the mapped water, not the 4 m grid's guess. */
const BURN = 100
/** Rise (m) a filled flat gains per node, so every node drains to a lower neighbour. */
const EPSILON = 1e-4

/**
 * A binary min-heap of node indices keyed by their elevation when pushed (the flood never changes
 * a node it has pushed), in typed arrays that double when full.
 */
const heap = (z: Float64Array) => {
  let items = new Int32Array(1024),
    keys = new Float64Array(1024),
    size = 0
  return {
    get size() {
      return size
    },
    push(n: number) {
      if (size === items.length) {
        const grown = new Int32Array(2 * size),
          more = new Float64Array(2 * size)
        grown.set(items)
        more.set(keys)
        items = grown
        keys = more
      }
      const key = z[n]!
      let k = size++
      while (k > 0) {
        const up = (k - 1) >> 1
        if (!(key < keys[up]!)) break
        items[k] = items[up]!
        keys[k] = keys[up]!
        k = up
      }
      items[k] = n
      keys[k] = key
    },
    pop(): number {
      const top = items[0]!
      size--
      if (size > 0) {
        const n = items[size]!,
          key = keys[size]!
        let k = 0
        for (;;) {
          const l = 2 * k + 1,
            r = l + 1
          let m = k,
            least = key
          if (l < size && keys[l]! < least) {
            m = l
            least = keys[l]!
          }
          if (r < size && keys[r]! < least) m = r
          if (m === k) break
          items[k] = items[m]!
          keys[k] = keys[m]!
          k = m
        }
        items[k] = n
        keys[k] = key
      }
      return top
    },
  }
}

/**
 * Priority-flood of `z` (`cols` × `rows`, in place) from its edge and the nodes `outside` the grid:
 * a node first reached from a lower one is raised just above it, each node reached marked in `seen`
 * (zeros when given). Its own function, so the flood's heap goes before the routing allocates. A
 * node outside is pushed only beside one that is not: one among outside nodes alone reaches none the
 * flood has not seen, and pushing every one (an L's notches, the sea) took the heap to 21.6 million
 * nodes on Lunigiana's grid with Bagnone's part, 0.4 GB of it, and the build's resident memory
 * 0.7 GB higher.
 */
const flood = (
  z: Float64Array,
  cols: number,
  rows: number,
  outside: (n: number) => boolean,
  seen: Uint8Array,
) => {
  const open = heap(z)
  /** Whether a neighbour of node (i, j) on the grid is not outside. */
  const besideInside = (i: number, j: number) => {
    for (let b = Math.max(0, j - 1); b <= Math.min(rows - 1, j + 1); b++)
      for (let a = Math.max(0, i - 1); a <= Math.min(cols - 1, i + 1); a++)
        if (!outside(b * cols + a)) return true
    return false
  }
  for (let n = 0; n < cols * rows; n++) {
    const i = n % cols,
      j = (n - i) / cols,
      out = outside(n)
    if (i > 0 && j > 0 && i < cols - 1 && j < rows - 1 && !out) continue
    seen[n] = 1
    if (!out || besideInside(i, j)) open.push(n)
  }
  while (open.size > 0) {
    const n = open.pop(),
      i = n % cols,
      j = (n - i) / cols
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const a = i + di,
          b = j + dj
        if (a < 0 || b < 0 || a >= cols || b >= rows) continue
        const m = b * cols + a
        if (seen[m] === 1) continue
        seen[m] = 1
        if (z[m]! <= z[n]!) z[m] = z[n]! + EPSILON
        open.push(m)
      }
  }
}

/**
 * The nodes of `listed` marked 1 (land), as bits, 32 to a word: all the catchments read of it, in an
 * eighth of the bytes (123 MB of Lunigiana's grid held through the build's peak, 15 MB).
 */
export const landBits = (listed: Uint8Array): Uint32Array => {
  const bits = new Uint32Array((listed.length + 31) >>> 5)
  for (let n = 0; n < listed.length; n++) if (listed[n] === 1) bits[n >>> 5]! |= 1 << (n & 31)
  return bits
}

/**
 * The water that burned each node it burned: its index, −2 where more than one did (where waters
 * meet), −1 for a node none burned. An open-addressing table of the burned nodes alone: an Int16
 * for each of Lunigiana's 86,374,926 nodes took 173 MB, and its 8,885 waters burn 691,375 of them
 * (0.8 %), which this holds in 2,097,152 slots, 12.6 MB.
 */
export const burned = () => {
  let bits = 16,
    keys = new Int32Array(1 << bits).fill(-1),
    values = new Int16Array(1 << bits),
    count = 0
  /** The slot of node `n` in `keys`: where it is held, or the empty one it would take. */
  const slotOf = (n: number): number => {
    const mask = keys.length - 1
    let s = Math.imul(n, 0x9e3779b1) >>> (32 - bits)
    while (keys[s] !== -1 && keys[s] !== n) s = (s + 1) & mask
    return s
  }
  const grow = () => {
    const [old, oldValues] = [keys, values]
    bits++
    keys = new Int32Array(1 << bits).fill(-1)
    values = new Int16Array(1 << bits)
    old.forEach((n, k) => {
      if (n === -1) return
      const s = slotOf(n)
      keys[s] = n
      values[s] = oldValues[k]!
    })
  }
  return {
    /** The water that burned node `n`, −2 for several, −1 for none. */
    get: (n: number): number => {
      const s = slotOf(n)
      return keys[s] === n ? values[s]! : -1
    },
    /** Records that water `w` burned node `n`: it owns the node alone, or no one does (−2). */
    burn: (n: number, w: number): void => {
      const s = slotOf(n)
      if (keys[s] === n) {
        if (values[s] !== w) values[s] = -2
        return
      }
      keys[s] = n
      values[s] = w
      if (++count * 2 > keys.length) grow()
    },
  }
}

/**
 * Area flowing in from beyond the grid, km²: where its stream crosses the grid's edge or a notch's
 * (x, y), and the stream's profiles (`along`: its water in play and beyond it), the sample of which
 * nearest the crossing, INSET m inside the grid, takes it.
 */
export interface Inflow {
  readonly x: number
  readonly y: number
  readonly km2: number
  readonly along: ReadonlyArray<Profile>
}

/** How far inside the grid an inflow's sample lies, m: past the edge nodes, which drain off it. */
const INSET = 12

/**
 * Upstream area (km²) at every sample of each profile in `wp`, from grid `g` before carving, whose
 * nodes it takes for its own (the water burned in, the pits filled, then each node's upstream area,
 * km²); `ids`
 * holds each profile's OSM vertex ids, where pieces meet. The
 * water is burned in BURN m under its own profile, the grid filled so every node drains (its edge
 * the outlet), each node routed to its steepest lower neighbour (D8) and the 4 m cells accumulated
 * downstream. Area flowing in from beyond the grid counts only as `inflows` give it, carried down
 * from where each stream comes in like their own. A node `land` does not mark (one no listed
 * tile holds, in an L's notch, or the sea's) is beyond the grid too, and never read: an
 * outlet below any ground, so the listed nodes beside it are an edge, as the grid's outermost are,
 * and the rivers reaching the sea drain into it.
 * `beyond` is the water the play area's outline cut off, on the grid's ground (each 2 m sample at
 * its ground less depth/2): burned as the play area's is, owning no node and never read, so a river
 * the outline cuts short of the grid's edge or a notch drains on down its own water, to its outlet
 * or back into the play area, rather than filling its trench, 100 m under the ground past the cut,
 * to its lowest way out (docs/map.md, section 6).
 */
export const catchments = (
  g: Grid,
  wp: ReadonlyArray<Profile>,
  ids: ReadonlyArray<ReadonlyArray<string | undefined>>,
  land?: Uint32Array,
  inflows: ReadonlyArray<Inflow> = [],
  beyond: ReadonlyArray<Profile> = [],
): Array<Float64Array> => {
  const { cols, rows, cell } = g,
    [oi, oj] = anchorNode(g)
  const z = g.z // burned, filled and accumulated in place: the grid is the build's uncarved copy
  const outside = (n: number) => land !== undefined && ((land[n >>> 5]! >>> (n & 31)) & 1) === 0
  /** Whether node `n` has a neighbour (in the 3 × 3 block, clamped to the grid) that is not beyond it. */
  const besideListed = (n: number): boolean => {
    const i = n % cols,
      j = (n - i) / cols
    for (let b = Math.max(0, j - 1); b <= Math.min(rows - 1, j + 1); b++)
      for (let a = Math.max(0, i - 1); a <= Math.min(cols - 1, i + 1); a++)
        if (!outside(b * cols + a)) return true
    return false
  }
  // An outlet below every listed node: the flood raises none beside it, D8 drains each of those out
  // of the grid into it, and it routes nothing on, so a listed node beside it gathers what an edge
  // node would. Only the nodes beside a listed one are ever read (the flood pushes those and D8 reads
  // a listed node's neighbours), so the rest of an unlisted tile's are left as they are: their pages
  // are never touched, 0.1 GB of Lunigiana's grid.
  for (let n = 0; n < cols * rows; n++) if (outside(n) && besideListed(n)) z[n] = -Infinity
  // The nearest node, measured from the anchor (the same on any grid round it).
  const nodeOf = (x: number, y: number) =>
    Math.min(rows - 1, Math.max(0, Math.round((y - g.ay) / cell) + oj)) * cols +
    Math.min(cols - 1, Math.max(0, Math.round((x - g.ax) / cell) + oi))
  /** Whether water leaves the grid at listed node `n`: on its edge, or beside a node beyond it. */
  const atOutlet = (n: number): boolean => {
    const i = n % cols,
      j = (n - i) / cols
    if (i === 0 || j === 0 || i === cols - 1 || j === rows - 1) return true
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) if (outside(n + dj * cols + di)) return true
    return false
  }
  const xOf = (n: number) => g.x0 + (n % cols) * cell,
    yOf = (n: number) => g.y0 + Math.floor(n / cols) * cell
  /** The listed node at (x, y), −1 where the grid holds no listed node within half a cell of it. */
  const nodeIn = (x: number, y: number): number => {
    const n = nodeOf(x, y)
    const near = Math.abs(xOf(n) - x) <= cell / 2 && Math.abs(yOf(n) - y) <= cell / 2
    return near && !outside(n) ? n : -1
  }
  /** Whether (x, y), at node `n`, lies INSET m from every node water leaves the grid at, along either axis. */
  const inset = (x: number, y: number, n: number): boolean => {
    const ci = n % cols,
      cj = (n - ci) / cols,
      r = Math.ceil(INSET / cell)
    for (let j = Math.max(0, cj - r); j <= Math.min(rows - 1, cj + r); j++)
      for (let i = Math.max(0, ci - r); i <= Math.min(cols - 1, ci + r); i++) {
        const m = j * cols + i
        if (outside(m) || !atOutlet(m)) continue
        if (Math.max(Math.abs(xOf(m) - x), Math.abs(yOf(m) - y)) < INSET) return false
      }
    return true
  }
  /**
   * The node each inflow comes in at: its stream's sample nearest its crossing, INSET m inside the
   * grid. None where the crossing lies on no edge of the grid's (a box or a notch's side) or no
   * sample is inside: another region's grid holds the point inside it (the coast's, the Magra's
   * mouth) or not at all, and a point the grid has grown past is no way in (Bagnone's part made
   * Lunigiana's north edge at y 13000 ground, and the Magra's heads came in nowhere).
   */
  const entries = inflows.flatMap(({ x, y, km2, along }) => {
    const at = nodeIn(x, y)
    if (at < 0 || !atOutlet(at)) return []
    let best = -1,
      least = Infinity
    for (const p of along)
      for (let k = 0; k < p.x.length; k++) {
        const px = p.x[k]!,
          py = p.y[k]!,
          n = nodeIn(px, py)
        if (n < 0 || !inset(px, py, n)) continue
        const d = Math.hypot(px - x, py - y)
        if (d < least) [best, least] = [n, d]
      }
    return best < 0 ? [] : [{ n: best, km2 }]
  })
  /**
   * Burns profile `p` BURN m under its surface, made monotone downstream along each stretch of it on
   * listed nodes (the play area's water is already, so it burns as it always did; the water beyond
   * it is not, as its stretch in a notch reads only the edge drawn on), and gives `own` each node
   * burned. Where it comes in from beyond the grid, its first nodes keep their ground: on the edge or
   * beside a notch, a trench BURN m under it is an outlet for all the water it joins. Water going out
   * there burns its last ones.
   */
  const burn = (p: Profile, own?: (n: number) => void) => {
    let low = Infinity,
      entering = true
    for (let k = 0; k < p.z.length; k++) {
      const n = nodeOf(p.x[k]!, p.y[k]!)
      if (outside(n)) {
        low = Infinity
        continue
      }
      if (entering && atOutlet(n)) continue
      entering = false
      low = Math.min(low, p.z[k]!)
      z[n] = Math.min(z[n]!, low - BURN)
      own?.(n)
    }
  }
  // Which water burned each node (-1 none, -2 more than one: where waters meet).
  if (wp.length > 0x7fff) throw new Error(`${wp.length} waters: their indices overflow an Int16`)
  const owner = burned()
  wp.forEach((p, w) => burn(p, (n) => owner.burn(n, w)))
  for (const p of beyond) burn(p)
  // One byte a node holds both what the routing needs of it, where it took two arrays: the high
  // nibble is the direction the node drains in plus one (0 for none), the low one the number of
  // nodes draining into it (at most 8), or DONE once every one of them is counted. The flood's marks
  // come first in the same bytes. That is 86 MB less on Lunigiana's 86 million nodes.
  const flow = new Uint8Array(cols * rows)
  flood(z, cols, rows, outside, flow)
  collect()
  flow.fill(0)
  // D8: each inner node drains to its steepest lower neighbour (its direction, the index of
  // (di, dj) in the 3 × 3 block, row by row); edge nodes and those beyond the grid leave it.
  const step = [-cols - 1, -cols, -cols + 1, -1, 0, 1, cols - 1, cols, cols + 1]
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < cols - 1; i++) {
      const n = j * cols + i
      if (outside(n)) continue
      let best = 0,
        dir = -1
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue
          const m = n + dj * cols + di,
            drop = (z[n]! - z[m]!) / (di !== 0 && dj !== 0 ? Math.SQRT2 : 1)
          if (drop > best) {
            best = drop
            dir = 3 * (dj + 1) + di + 1
          }
        }
      if (dir >= 0) {
        flow[n]! |= (dir + 1) << 4
        flow[n + step[dir]!]!++
      }
    }
  // Accumulate from the ridges down, in Kahn's order: each node with nothing above it, last first,
  // then on down its path while every node above the next is counted (marked DONE, so it is not
  // taken for a ridge again). A stack of the ridges gave the same order, and the same sums.
  const DONE = 15
  // The routing read the last of the ground: each node's area takes its place (the 312 MB of
  // Lunigiana's 39 million nodes a grid of their own took).
  // Only the listed nodes' areas are read, and they are all written: a node beyond the grid never is.
  const area = z
  for (let n = 0; n < area.length; n++) if (!outside(n)) area[n] = (cell * cell) / 1e6
  for (const { n, km2 } of entries) area[n]! += km2
  for (let top = area.length - 1; top >= 0; top--) {
    if ((flow[top]! & 15) !== 0) continue
    for (let n = top; flow[n]! >> 4 !== 0;) {
      const m = n + step[(flow[n]! >> 4) - 1]!
      area[m] = area[m]! + area[n]!
      if ((--flow[m]! & 15) !== 0) break
      flow[m]! |= DONE
      n = m
    }
  }
  // Near another water D8 may route its flow through this one's nodes (a tail running beside the
  // river it joins): only nodes clear of every other water by two nodes count.
  const clear = (n: number, w: number): boolean => {
    const ci = n % cols,
      cj = (n - ci) / cols
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        const i = ci + di,
          j = cj + dj
        if (i < 0 || j < 0 || i >= cols || j >= rows) continue
        const o = owner.get(j * cols + i)
        if (o !== -1 && o !== w) return false
      }
    return true
  }
  // Each piece starts with what the pieces ending where it begins bring (a confluence adds them up, a
  // fork shares them among its arms),
  // then reads the most its own clear burned nodes around each sample gather (D8 may cut a bend's
  // corner past a sample's node), never less than upstream; the last sample keeps what came down to
  // it (a confluence is the receiving water's).
  const out: Array<Float64Array | undefined> = wp.map(() => undefined)
  // The pieces ending at each node (not a loop on it), in order, and how many start there.
  const endAt = new Map<string, Array<number>>(),
    starts = new Map<string, number>()
  ids.forEach((v, u) => {
    const a = v[0],
      b = v.at(-1)
    if (b !== undefined && a !== b) endAt.set(b, [...(endAt.get(b) ?? []), u])
    if (a !== undefined) starts.set(a, (starts.get(a) ?? 0) + 1)
  })
  const solve = (w: number): Float64Array => {
    const known = out[w]
    if (known !== undefined) return known
    const p = wp[w]!,
      start = ids[w]![0]
    const result = new Float64Array(p.x.length)
    out[w] = result // a loop of pieces reads zeros rather than recursing for ever
    // What comes down to its start, shared among the arms that leave it (a braid's rejoin adds them up again).
    let carried = 0
    if (start !== undefined) {
      for (const u of endAt.get(start) ?? []) if (u !== w) carried += solve(u).at(-1)!
      carried /= starts.get(start)!
    }
    for (let k = 0; k < p.x.length; k++) {
      let most = k > 0 ? result[k - 1]! : carried
      if (k === 0 || k < p.x.length - 1) {
        const c = nodeOf(p.x[k]!, p.y[k]!),
          ci = c % cols,
          cj = (c - ci) / cols
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const i = ci + di,
              j = cj + dj
            if (i < 0 || j < 0 || i >= cols || j >= rows) continue
            const n = j * cols + i
            if (owner.get(n) === w && clear(n, w)) most = Math.max(most, area[n]!)
          }
      }
      result[k] = most
    }
    return result
  }
  return wp.map((_, w) => solve(w))
}
