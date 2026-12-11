import assert from "node:assert/strict"
import { test } from "node:test"

import type { Answer, Bbox } from "../fetch-osm.ts"
import { type Pinned, extractBoxes, osmOver, wholeRelations } from "../osm-box.ts"
import { type Osm, parseOsm } from "../osm.ts"
import type { Lock } from "../raw-lock.ts"

/** OSM XML of `nodes` (id: lon, lat), `ways` (id: node ids, tags) and `relations` (id: members, ways unless named, with roles; tags). */
const xml = (
  nodes: Readonly<Record<string, readonly [number, number]>>,
  ways: Readonly<Record<string, readonly [ReadonlyArray<number>, Record<string, string>?]>> = {},
  relations: Readonly<
    Record<
      string,
      readonly [ReadonlyArray<readonly [number, string, string?]>, Record<string, string>]
    >
  > = {},
): string => {
  const tags = (t: Record<string, string> = {}) =>
    Object.entries(t).map(([k, v]) => `<tag k="${k}" v="${v}"/>`)
  return [
    '<osm version="0.6">',
    ...Object.entries(nodes).map(
      ([id, [lon, lat]]) => `<node id="${id}" lat="${lat}" lon="${lon}"/>`,
    ),
    ...Object.entries(ways).map(
      ([id, [nds, t]]) =>
        `<way id="${id}">${nds.map((n) => `<nd ref="${n}"/>`).join("")}${tags(t).join("")}</way>`,
    ),
    ...Object.entries(relations).map(
      ([id, [members, t]]) =>
        `<relation id="${id}">${members.map(([ref, role, type = "way"]) => `<member type="${type}" ref="${ref}" role="${role}"/>`).join("")}${tags(t).join("")}</relation>`,
    ),
    "</osm>",
  ].join("\n")
}

/** The ids `osm` holds, by kind, as numbers in its order. */
const ids = (osm: Osm) => ({
  nodes: [...osm.nodes.keys()].map(Number),
  ways: [...osm.ways.keys()].map(Number),
  relations: [...osm.relations.keys()].map(Number),
})

/** A fake `/map` over `whole`'s elements: the nodes in the box asked, the ways meeting it whole, and the relations they meet. */
const fakeMap = (whole: Osm) => {
  const asked: Array<Bbox> = []
  const ask = ([w, s, e, n]: Bbox): Promise<Answer> => {
    asked.push([w, s, e, n])
    const inside = new Set(
      [...whole.nodes.values()]
        .filter((p) => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n)
        .map((p) => p.id),
    )
    const ways = [...whole.ways.values()].filter((way) => way.nds.some((id) => inside.has(id)))
    const wayIds = new Set(ways.map((way) => way.id))
    const nodes = [...whole.nodes.values()].filter(
      (p) => inside.has(p.id) || ways.some((way) => way.nds.includes(p.id)),
    )
    const rels = [...whole.relations.values()].filter((r) =>
      r.members.some((m) => (m.type === "way" ? wayIds.has(m.ref) : inside.has(m.ref))),
    )
    return Promise.resolve({
      status: 200,
      text: xml(
        Object.fromEntries(nodes.map((p) => [p.id, [p.lon, p.lat]])),
        Object.fromEntries(ways.map((way) => [way.id, [way.nds.map(Number), way.tags]])),
        Object.fromEntries(
          rels.map((r) => [r.id, [r.members.map((m) => [Number(m.ref), m.role, m.type]), r.tags]]),
        ),
      ),
    })
  }
  return { ask, asked }
}

/**
 * A strip of OSM along lat 44.0–44.2, lon 10.0–10.4: a node every 0.1° of longitude on lat 44.1
 * (1 at lon 10.0 … 5 at lon 10.4), a road through all five (way 10), a hut way round node 5
 * reaching lat 44.15 (way 11: nodes 5, 6, 5), a wood relation (20) of way 12 (nodes 1 and 7, at lon
 * 10.0, lat 44.19) and way 13, far north (nodes 8 and 9, lat 45), a comune (21) of way 12 and
 * way 14, along lat 44.01 (nodes 30 and 31), and one (22) of way 13 round its centre, node 2.
 */
const WORLD = parseOsm(
  xml(
    {
      1: [10.0, 44.1],
      2: [10.1, 44.1],
      3: [10.2, 44.1],
      4: [10.3, 44.1],
      5: [10.4, 44.1],
      6: [10.4, 44.15],
      7: [10.0, 44.19],
      8: [10.0, 45],
      9: [10.1, 45],
      30: [10.2, 44.01],
      31: [10.22, 44.01],
    },
    {
      10: [[1, 2, 3, 4, 5], { highway: "track" }],
      11: [[5, 6, 5], { building: "hut" }],
      12: [[1, 7]],
      13: [[8, 9]],
      14: [[30, 31]],
    },
    {
      20: [
        [
          [12, "outer"],
          [13, "outer"],
        ],
        { type: "multipolygon", natural: "wood" },
      ],
      21: [
        [
          [12, "outer"],
          [14, "outer"],
        ],
        { boundary: "administrative", admin_level: "8" },
      ],
      22: [
        [
          [13, "outer"],
          [2, "admin_centre", "node"],
        ],
        { boundary: "administrative", admin_level: "8" },
      ],
    },
  ),
)

/** A pinned extract over lon 10.0–10.25 (`/map` over it, as fetch-osm wrote it), and its lock entry. */
const PINNED_BOX: Bbox = [10.0, 44.0, 10.25, 44.2]
const pinned = async (): Promise<Pinned> => {
  const { ask } = fakeMap(WORLD)
  return {
    file: "osm/west.osm.gz",
    boxes: [PINNED_BOX],
    osm: parseOsm((await ask(PINNED_BOX)).text),
  }
}

test("extractBoxes reads the /map boxes each OSM extract's lock source names, and no other file's", () => {
  const entry = (source: string) => ({ sha256: "0".repeat(64), bytes: 1, source })
  const lock: Lock = {
    "osm/a.osm.gz": entry(
      "https://api.openstreetmap.org/api/0.6/map?bbox=10.000000,44.000000,10.100000,44.100000, https://api.openstreetmap.org/api/0.6/map?bbox=10.100000,44.000000,10.200000,44.050000 and each area multipolygon's /relation/<id>/full, fetched 2026-12-08",
    ),
    "rer/dtm.tif": entry("https://example.org/wcs?bbox=1,2,3,4"),
  }
  assert.deepEqual(extractBoxes(lock), [
    {
      file: "osm/a.osm.gz",
      boxes: [
        [10, 44, 10.1, 44.1],
        [10.1, 44, 10.2, 44.05],
      ],
    },
  ])
})

test("osmOver asks /map for nothing inside a pinned extract's box, and keeps what meets the box", async () => {
  const { ask, asked } = fakeMap(WORLD)
  const osm = await osmOver([10.05, 44.05, 10.15, 44.15], { pinned: [await pinned()], ask })
  assert.deepEqual(asked, [])
  // Node 2 inside, the road through it whole, and the comune whose centre it is; the other
  // relations' ways 12 and 14 do not meet the box.
  assert.deepEqual(ids(osm), { nodes: [1, 2, 3, 4, 5], ways: [10], relations: [22] })
})

// Regression: Sarzana's box + 1 km left a piece under 0.1 m wide beside an extract's box, which
// /map, on 6 decimals, would have been asked for with its west and east the same.
test("osmOver asks nothing for a box whose edge lies within 0.1 m of a pinned extract's", async () => {
  const { ask, asked } = fakeMap(WORLD)
  await osmOver([10.05, 44.05, 10.2500002, 44.15], { pinned: [await pinned()], ask })
  assert.deepEqual(asked, [])
})

test("osmOver asks /map for the part of the box no pinned extract covers, and merges the answers", async () => {
  const { ask, asked } = fakeMap(WORLD)
  const osm = await osmOver([10.15, 44.05, 10.45, 44.18], { pinned: [await pinned()], ask })
  assert.deepEqual(asked, [[10.25, 44.05, 10.45, 44.18]])
  assert.deepEqual(ids(osm), { nodes: [1, 2, 3, 4, 5, 6], ways: [10, 11], relations: [] })
})

test("osmOver with no pinned extract asks /map for the whole box", async () => {
  const { ask, asked } = fakeMap(WORLD)
  const osm = await osmOver([10.35, 44.05, 10.45, 44.18], { pinned: [], ask })
  assert.deepEqual(asked, [[10.35, 44.05, 10.45, 44.18]])
  assert.deepEqual(ids(osm), { nodes: [1, 2, 3, 4, 5, 6], ways: [10, 11], relations: [] })
})

test("osmOver keeps the relations that meet the box, with the member ways it holds when asked", async () => {
  const { ask } = fakeMap(WORLD)
  const box: Bbox = [10.0, 44.15, 10.05, 44.2]
  // Way 12 meets the box at node 7, so both its relations do.
  assert.deepEqual(ids(await osmOver(box, { pinned: [await pinned()], ask })), {
    nodes: [1, 7],
    ways: [12],
    relations: [20, 21],
  })
  // With members, the comune keeps way 14, which the pinned extract holds, and the wood lacks way
  // 13, which /map never gave.
  assert.deepEqual(ids(await osmOver(box, { members: true, pinned: [await pinned()], ask })), {
    nodes: [1, 7, 30, 31],
    ways: [12, 14],
    relations: [20, 21],
  })
})

test("wholeRelations asks only for the relations missing a member way or node, and adds them whole", async () => {
  const { ask } = fakeMap(WORLD)
  const osm = await osmOver([10.0, 44.15, 10.05, 44.2], {
    members: true,
    pinned: [await pinned()],
    ask,
  })
  const asked: Array<string> = []
  const full = (id: string) => {
    asked.push(id)
    return Promise.resolve(
      xml(
        { 1: [10.0, 44.1], 7: [10.0, 44.19], 8: [10.0, 45], 9: [10.1, 45] },
        { 12: [[1, 7]], 13: [[8, 9]] },
        {
          20: [
            [
              [12, "outer"],
              [13, "outer"],
            ],
            { type: "multipolygon", natural: "wood" },
          ],
        },
      ),
    )
  }
  const whole = await wholeRelations(osm, ["20", "21"], full)
  assert.deepEqual(asked, ["20"])
  assert.deepEqual(ids(whole), {
    nodes: [1, 7, 8, 9, 30, 31],
    ways: [12, 13, 14],
    relations: [20, 21],
  })
  await wholeRelations(whole, ["20"], full)
  assert.deepEqual(asked, ["20"], "a whole relation is not asked again")
})
