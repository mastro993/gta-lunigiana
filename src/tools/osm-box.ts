// OSM over a box for the scoping tools (`footprint-check`, `coverage`), without Overpass, which is
// often down when a part starts: the pinned extracts in data/raw/osm (fetch-osm's) where the boxes
// the lock records they were asked for cover it, and the OSM API's `/map` (fetch-osm's `askMap`,
// split on a 400 as `fetchSplit` does) for the rest, one box after another. `/map` answers the nodes
// in a box, the ways with a node in it whole and the relations those meet (not their other
// members), so what `osmOver` keeps is what an Overpass bbox query selects: the nodes in the box,
// the ways with a node in it with all their nodes, and the relations with a member node or way
// there; with `members`, as its recursion down (`>`) gives, each such relation's member ways held
// too. `wholeRelations` asks for the rest of a relation.

import { existsSync } from "node:fs"
import { join } from "node:path"

import { type Answer, type Bbox, askMap, askRelation, fetchSplit, rectMinus } from "./fetch-osm.ts"
import { fromLocal } from "./geometry.ts"
import { type Osm, mergeOsm, parseOsm, readOsm } from "./osm.ts"
import { type Lock, RAW_DIR, readLock } from "./raw-lock.ts"
import type { Rect } from "./region.ts"

/** An OSM extract's `/map` boxes, by its path under data/raw. */
interface ExtractBoxes {
  readonly file: string
  readonly boxes: ReadonlyArray<Bbox>
}

/** A pinned extract: its boxes and its elements. */
export interface Pinned extends ExtractBoxes {
  readonly osm: Osm
}

/** The `/map` boxes each OSM extract in `lock` was asked for, read from its source (`sourceOf` in fetch-osm.ts). */
export const extractBoxes = (lock: Lock): Array<ExtractBoxes> =>
  Object.entries(lock)
    .filter(([file]) => file.startsWith("osm/"))
    .map(([file, { source }]) => ({
      file,
      boxes: [...source.matchAll(/\/map\?bbox=(-?[\d.]+(?:,-?[\d.]+){3})/g)].map(
        (m) => m[1]!.split(",").map(Number) as unknown as Bbox,
      ),
    }))

/** The local rectangle `[x0, y0, x1, y1]` in degrees, as `/map` takes a box. */
export const bboxOf = ([x0, y0, x1, y1]: Rect): Bbox => {
  const [s, w] = fromLocal(x0, y0),
    [n, e] = fromLocal(x1, y1)
  return [w, s, e, n]
}

const meets = (a: Bbox, b: Bbox): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** The extracts on disk whose boxes meet `box`, read. */
const pinnedOver = (box: Bbox): Array<Pinned> =>
  extractBoxes(readLock())
    .filter(
      ({ file, boxes }) => boxes.some((b) => meets(b, box)) && existsSync(join(RAW_DIR, file)),
    )
    .map((e) => ({ ...e, osm: readOsm(join(RAW_DIR, e.file)) }))

/**
 * What of `osm` meets `box`: the nodes in it, the ways with one of them and the relations with a
 * member node in it or a member way kept; with `members`, each such relation's member ways `osm`
 * holds too. The ways come with their nodes.
 */
const within = (osm: Osm, [w, s, e, n]: Bbox, members: boolean): Osm => {
  const inside = (id: string) => {
    const p = osm.nodes.get(id)
    return p !== undefined && p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n
  }
  const ways = new Map([...osm.ways].filter(([, way]) => way.nds.some(inside)))
  const relations = new Map(
    [...osm.relations].filter(([, r]) =>
      r.members.some((m) =>
        m.type === "way" ? ways.has(m.ref) : m.type === "node" && inside(m.ref),
      ),
    ),
  )
  if (members)
    for (const r of relations.values())
      for (const m of r.members) {
        const way = osm.ways.get(m.ref)
        if (m.type === "way" && way !== undefined) ways.set(m.ref, way)
      }
  const held = new Set([...ways.values()].flatMap((way) => way.nds))
  const nodes = new Map([...osm.nodes].filter(([id]) => held.has(id) || inside(id)))
  return { nodes, ways: new Map([...ways].sort((a, b) => Number(a[0]) - Number(b[0]))), relations }
}

/** Where `osmOver` reads: by default the extracts the lock lists that meet the box and are on disk, and the OSM API's `/map`. */
interface Sources {
  /** Whether each relation kept comes with the member ways held (`within`). */
  readonly members?: boolean
  readonly pinned?: ReadonlyArray<Pinned>
  readonly ask?: (bbox: Bbox) => Promise<Answer>
}

/**
 * OSM over `box` (degrees, as `bboxOf` gives it): the `pinned` extracts where their boxes cover it,
 * `/map` (`ask`) over each piece of the box they leave, in turn, merged (the pinned first,
 * `mergeOsm`) and cut to what meets the box (`within`).
 * The box is taken on the 6 decimals (about 0.1 m) the extracts' boxes and `/map` are on, so an
 * edge a hair from an extract's leaves no piece too thin to ask for.
 */
export const osmOver = async (
  box: Bbox,
  { members = false, pinned = pinnedOver(box), ask = askMap }: Sources = {},
): Promise<Osm> => {
  const need = box.map((v) => Math.round(v * 1e6) / 1e6) as unknown as Bbox
  const rest = pinned
    .flatMap((p) => p.boxes)
    .reduce<Array<Bbox>>((pieces, b) => pieces.flatMap((piece) => rectMinus(piece, b)), [need])
  const asked: Array<Osm> = []
  for (const piece of rest) {
    console.log(`asking /map over ${piece.map((v) => v.toFixed(6)).join(",")}`)
    await fetchSplit(piece, ask, (_, text) => asked.push(parseOsm(text)))
  }
  return within(mergeOsm([...pinned.map((p) => p.osm), ...asked]), need, members)
}

/**
 * `osm` with each relation of `ids` whole: one missing a member way, or a node of one, is asked
 * for (`ask`, `/relation/<id>/full`), one after another, and merged in.
 */
export const wholeRelations = async (
  osm: Osm,
  ids: ReadonlyArray<string>,
  ask: (id: string) => Promise<string> = askRelation,
): Promise<Osm> => {
  const asked: Array<Osm> = []
  for (const id of ids) {
    const r = osm.relations.get(id)
    const whole = r?.members.every((m) => {
      if (m.type !== "way") return true
      const way = osm.ways.get(m.ref)
      return way?.nds.every((nd) => osm.nodes.has(nd)) === true
    })
    if (whole === true) continue
    console.log(`asking for relation ${id} whole`)
    asked.push(parseOsm(await ask(id)))
  }
  return asked.length === 0 ? osm : mergeOsm([osm, ...asked])
}
