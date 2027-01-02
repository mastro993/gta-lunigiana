// OSM API 0.6 XML reader (regex based; the files come from the API via fetch-osm.ts, so the layout
// is fixed), the merge of a region's parts' files into one, and multipolygon ring assembly. Ported
// from .research/scratch-osm-monzone/{lib,geo}.ts.
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"

import { collect } from "./collect.ts"

export type Tags = Record<string, string>
interface OsmNode {
  readonly id: string
  readonly lat: number
  readonly lon: number
  readonly tags: Tags
}
export interface OsmWay {
  readonly id: string
  readonly nds: ReadonlyArray<string>
  readonly tags: Tags
}
interface OsmMember {
  readonly type: string
  readonly ref: string
  readonly role: string
}
interface OsmRelation {
  readonly id: string
  readonly members: ReadonlyArray<OsmMember>
  readonly tags: Tags
}
export interface Osm {
  readonly nodes: Map<string, OsmNode>
  readonly ways: Map<string, OsmWay>
  readonly relations: Map<string, OsmRelation>
}

const NAMED: Tags = { quot: '"', amp: "&", apos: "'", lt: "<", gt: ">" }
const unescape = (s: string) =>
  s.replaceAll(
    /&(quot|amp|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi,
    (_, e: string) =>
      NAMED[e] ??
      String.fromCodePoint(
        e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10),
      ),
  )

const attrs = (s: string): Tags => {
  const out: Tags = {}
  for (const m of s.matchAll(/([\w:]+)="([^"]*)"/g)) out[m[1]!] = unescape(m[2]!)
  return out
}

/**
 * Reads attribute `name` of an element's head, a number: an element needs three at most of the nine
 * a node carries (its user, version and changeset among them). It passes over each attribute before
 * it whole, as a value can end like one: a user named "nobody lat=".
 */
const attrOf = (name: string) => {
  const which = new RegExp(`^(?:[^"]*"[^"]*")*?\\s*${name}="([^"]*)"`)
  return (head: string) => which.exec(head)?.[1]
}
const idOf = attrOf("id"),
  latOf = attrOf("lat"),
  lonOf = attrOf("lon")

/**
 * Gives a match in a file's text as a string of its own, one for every match that reads the same. A
 * match of 13 characters or more is a slice that keeps the whole text it was cut from, so one value
 * the build keeps (a road's name, a member's role "platform_entry_only") would keep a file's text
 * alive with it: 381 MB for Lunigiana's files, through the sources' stage, where the build peaks.
 */
const owner = () => {
  const own = new Map<string, string>()
  return (match: string): string => {
    const met = own.get(match)
    if (met !== undefined) return met
    const copy = Buffer.from(match).toString()
    own.set(copy, copy)
    return copy
  }
}

/** The tags of every node with no body, one object for all of them. */
const NO_TAGS: Tags = Object.freeze({})

const tagsOf = (body: string, own: ReturnType<typeof owner>): Tags => {
  if (body === "") return NO_TAGS
  const t: Tags = {}
  for (const m of body.matchAll(/<tag k="([^"]*)" v="([^"]*)"\s*\/>/g))
    t[unescape(m[1]!)] = own(unescape(m[2]!))
  return t
}

/**
 * Parses OSM API 0.6 XML: a `/map` or `/relation/<id>/full` answer, or a file fetch-osm wrote. The
 * nodes with no tags share one empty object, and a way names its nodes by the nodes' own id strings:
 * the build holds the extracts through the sources' stage, whose every full collection marks them.
 */
export const parseOsm = (xml: string): Osm => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() },
    own = owner()
  for (const m of xml.matchAll(/<(node|way|relation)\s([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
    const head = m[2]!,
      body = m[3] ?? "",
      tags = tagsOf(body, own),
      id = idOf(head)!
    if (m[1] === "node") osm.nodes.set(id, { id, lat: +latOf(head)!, lon: +lonOf(head)!, tags })
    else if (m[1] === "way")
      osm.ways.set(id, {
        id,
        nds: [...body.matchAll(/<nd ref="(\d+)"/g)].map((x) => osm.nodes.get(x[1]!)?.id ?? x[1]!),
        tags,
      })
    else
      osm.relations.set(id, {
        id,
        tags,
        members: [...body.matchAll(/<member\s([^>]*)\/>/g)].map((x) => {
          const ma = attrs(x[1]!)
          return { type: own(ma.type!), ref: ma.ref!, role: own(ma.role ?? "") }
        }),
      })
  }
  return osm
}

/** Reads an OSM XML file, gzipped when the name ends in .gz. */
export const readOsm = (path: string): Osm => {
  const raw = readFileSync(path)
  return parseOsm((path.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8"))
}

/** Adds to `into` each element of `from` whose id it does not hold yet. */
const addNew = <T>(into: Map<string, T>, from: ReadonlyMap<string, T>): void => {
  for (const [id, element] of from) if (!into.has(id)) into.set(id, element)
}

/** `elements` ordered by numeric id, as `osmXml` (fetch-osm.ts) writes each kind. */
const byId = <T>(elements: ReadonlyMap<string, T>): Map<string, T> =>
  new Map([...elements].sort((a, b) => Number(a[0]) - Number(b[0])))

/**
 * `osms`, a region's parts' extracts in build order, as one: each id's element from the first of
 * them that holds it, and each kind ordered by numeric id, as one fetch over all the parts would
 * have written them (`osmXml` in fetch-osm.ts). Neighbouring parts' extracts overlap by fetch-osm's
 * margin at least, and an element fetched on another day may differ: the earlier part's stays.
 * fetch-osm writes each file in that order already, so one part's merge holds the same elements in
 * the same order as its file read alone.
 */
export const mergeOsm = (osms: Iterable<Osm>): Osm => {
  const merged: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  for (const osm of osms) {
    addNew(merged.nodes, osm.nodes)
    addNew(merged.ways, osm.ways)
    addNew(merged.relations, osm.relations)
  }
  return { nodes: byId(merged.nodes), ways: byId(merged.ways), relations: byId(merged.relations) }
}

/**
 * Reads the OSM files at `paths` (`osmFiles` in region.ts) into one (`mergeOsm`), a file at a time,
 * so the merge and one file's parse are all it holds at once, and collects after each: a file's
 * inflated bytes, its text and the parse's slices (100 MB and more for the coast's) were garbage
 * the resident set kept until V8 next collected. Lunigiana's sources stood at 1,340 MB resident
 * after the read rather than 1,748 MB, and peaked at 2.62 GB rather than 2.78 GB (one build each,
 * to the end of the sources' stage).
 */
export const readOsms = (paths: ReadonlyArray<string>): Osm =>
  mergeOsm(
    paths.values().map((path) => {
      const osm = readOsm(path)
      collect()
      return osm
    }),
  )

/** Joins a relation's member ways with `role` into closed rings of node ids (first id repeated last). Unclosed chains are dropped. */
export const assembleRings = (osm: Osm, rel: OsmRelation, role: string): Array<Array<string>> => {
  const chains = rel.members
    .filter((m) => m.type === "way" && m.role === role && osm.ways.has(m.ref))
    .map((m) => [...osm.ways.get(m.ref)!.nds])
  const rings: Array<Array<string>> = []
  while (chains.length > 0) {
    let cur = chains.shift()!
    for (let grown = true; cur[0] !== cur.at(-1) && grown;) {
      grown = false
      for (let i = 0; i < chains.length; i++) {
        const c = chains[i]!
        if (c[0] === cur.at(-1)) cur = cur.concat(c.slice(1))
        else if (c.at(-1) === cur.at(-1)) cur = cur.concat(c.slice(0, -1).reverse())
        else if (c.at(-1) === cur[0]) cur = c.concat(cur.slice(1))
        else if (c[0] === cur[0]) cur = c.slice(1).reverse().concat(cur)
        else continue
        chains.splice(i, 1)
        grown = true
        break
      }
    }
    if (cur[0] === cur.at(-1)) rings.push(cur)
  }
  return rings
}
