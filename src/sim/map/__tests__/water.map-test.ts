// The water's checks over the whole of Lunigiana's map: each river's width and bed by reach, its
// catchment along its course and from beyond the grid's edge, and the walls by the water.
import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { pointInRing as inRing } from "../../../tools/geometry.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { OFF_MAP } from "../../../tools/off-map.ts"
import { PARTS } from "../../../tools/region.ts"
import { polygonWidth } from "../../../tools/water-span.ts"
import { PERCH } from "../../../tools/water.ts"
import { MEAN, SPATE } from "../../__tests__/flows.ts"
import { meets } from "../../body.ts"
import { fillPolygon, inRings, segDist2, segmentDistance } from "../../collide.ts"
import { channelOf, SEA_LEVEL, STAGE } from "../../water/channel.ts"
import { waterIndex } from "../../water/rivers.ts"
import { terrainZ } from "../ground.ts"
import { MAP, outlineDistance, wallsNear } from "../index.ts"
import { isWaterArea } from "../kinds.ts"

/** The dense layers and the vectors live in the tiles: these checks read them all, joined in the whole map's order. */
const WHOLE = wholeMap()

test("water: the Lucido is 8 m on the valley floor and 4 m above Vinca", () => {
  const w = (id: number) => WHOLE.water.find((o) => o.id === id)?.w
  assert.deepEqual([w(254825035), w(140780317), w(696231807), w(687230881)], [8, 4, 8, 14])
})

// Issue #17: the Aulella's valley row keeps lucido's ways; its gorge above the Tassonaro's mouth, the
// Rosaro above Fivizzano and the Mommio below 775 m are wooded torrents; the Rosaro's river part has
// its own bed; their heads are named streams. Issue #18: below the Lombardello's mouth the Bardine
// runs in its valley bed; from the Bardinello's mouth, and the Bardinello below the Pesciola's, they
// run in the Rosaro's bed; up to the Caldia's mouth the Bardinello is a wooded torrent, and so is the
// Pesciola, all its course. Each pair is the two ways either side of a threshold of water-sizes.ts,
// with its mean ground.
test("water: the Aulella, Rosaro, Mommio, Bardine, Bardinello and Pesciola take their measured widths by reach", () => {
  const w = (id: number) => WHOLE.water.find((o) => o.id === id)?.w
  // Aulella: lucido's 788520105 (205 m), the gorge's 788514364 (294 m), the head's 788514391 (363 m).
  assert.deepEqual([w(788520105), w(788514364), w(788514391)], [12, 6, 4])
  // Rosaro: its river part 687230888, a stream above Fivizzano 790403608.
  assert.deepEqual([w(687230888), w(790403608)], [7, 6])
  // Mommio: 788514606 (303 m) and 788514696 (766 m) wooded, 788514702 (782 m) a named stream.
  assert.deepEqual([w(788514606), w(788514696), w(788514702)], [6, 6, 4])
  // Bardine: 790365291 (88 m) above the Lombardello's mouth, 790365292 (82 m) below it.
  assert.deepEqual([w(790365291), w(790365292)], [7, 12])
  // Bardine: 797861302 (141 m) below the Bardinello's mouth, its head 797861301 (150 m).
  assert.deepEqual([w(797861302), w(797861301)], [7, 4])
  // Bardinello: 797861257 (150 m) below the Pesciola's mouth, 797861254 (157 m) above it.
  assert.deepEqual([w(797861257), w(797861254)], [7, 6])
  // Bardinello: 797860930 (266 m) below the Caldia's mouth, 797860907 (269 m) above it.
  assert.deepEqual([w(797860930), w(797860907)], [6, 4])
  // Regression: the Pesciola, the larger branch where it joins the Bardinello (18 km² to its 15),
  // was a named stream's 4 m: its head 797860953 (234 m, 8.9 km²) and its last way 797861233 (158 m).
  assert.deepEqual([w(797860953), w(797861233)], [6, 6])
})

// Issue #19: the Taverone runs in the Rosaro's bed all its course on the map; the Osca and the
// Penolo are named streams down to a tributary's mouth, wooded torrents down to their gravel fans,
// and fans to the Magra; the Aulella keeps its valley bed down to Aulla; the Magra's line takes its
// water's width. Each pair is the two ways either side of a threshold of water-sizes.ts, with its mean
// ground; a fan is told from a named stream by its bed.
test("water: the Taverone, the Osca, the Penolo, the lower Aulella and the Magra take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed]
  }
  // Taverone: 700556145 (141 m) from the map's north edge, 1161664524 (65 m) to the Magra.
  assert.deepEqual(
    [size(700556145), size(1161664524)],
    [
      [7, 7],
      [7, 7],
    ],
  )
  // Osca: 789355154 (269.3 m) above the Canale di Borra Grande's mouth, 789355149 (253.5 m) below.
  assert.deepEqual(
    [size(789355154), size(789355149)],
    [
      [4, 3],
      [6, 4],
    ],
  )
  // Osca: 789355086 (110.9 m) its last in the woods, 789355090 (109.0 m) its first on the fan.
  assert.deepEqual(
    [size(789355086), size(789355090)],
    [
      [6, 4],
      [4, 13],
    ],
  )
  // Penolo: 789354800 (204.3 m) above an unnamed stream's mouth, 789354799 (199.3 m) below it.
  assert.deepEqual(
    [size(789354800), size(789354799)],
    [
      [4, 3],
      [6, 4],
    ],
  )
  // Penolo: 789355011 (95.8 m) its last rocky way, 789354987 (89.6 m) its first on the fan.
  assert.deepEqual(
    [size(789355011), size(789354987)],
    [
      [6, 4],
      [4, 13],
    ],
  )
  // The Aulella's last way 172808472 (79.7 m) and the Magra's 86161807.
  assert.deepEqual(
    [size(172808472), size(86161807)],
    [
      [12, 13],
      [25, 13.5],
    ],
  )
})

// Issue #20: the Vara's line runs in its river polygons all its course on the map and takes the
// Magra's water; the Amola is a named stream in its hills, a fan across the plain and a named stream
// again in its banked channel to the Magra; the Durasca is a wooded torrent; the Canale Lunense is
// 5 m all its course. Each pair is the two ways either side of a threshold of water-sizes.ts, with
// its mean ground.
test("water: the Vara, the Amola, the Durasca and the Canale Lunense take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed]
  }
  // Vara: 135716629, from the play area's north edge to Fornola.
  assert.deepEqual(size(135716629), [25, 13.5])
  // Amola: 206634001 (117.7 m) from its source to the foot of its hills, 917637857 (36.9 m) its
  // first on the fan.
  assert.deepEqual(
    [size(206634001), size(917637857)],
    [
      [4, 3],
      [4, 13],
    ],
  )
  // Amola: 238383122 (29.3 m) its last on the fan, 238383121 (14.6 m) its channel to the Magra.
  assert.deepEqual(
    [size(238383122), size(238383121)],
    [
      [4, 13],
      [4, 3],
    ],
  )
  // Durasca: 157849907, its one way on the map, 11.0 km² across the west edge.
  assert.deepEqual(size(157849907), [6, 4])
  // Canale Lunense: 206635895 by Albiano, 843063273 above Sarzana.
  assert.deepEqual(
    [size(206635895), size(843063273)],
    [
      [5, 3.5],
      [5, 3.5],
    ],
  )
})

// Issue #22: the Torrente Bagnone runs in its valley bed below the Redivalle's mouth and is a wooded
// torrent up to the Canale di Paitino's; the Redivalle is an open gravel bed below the Fiumenta's
// mouth and wooded to the end of the LiDAR; the Acquetta is wooded to the end of the LiDAR. Each pair
// is the two ways either side of a threshold of water-sizes.ts, with its mean ground.
test("water: the Bagnone, the Redivalle and the Acquetta take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  // Bagnone: 791686499 (295.4 m) above the Redivalle's mouth, 791686470 (281.2 m) below it.
  assert.deepEqual(
    [size(791686499), size(791686470)],
    [
      [6, 4, 1.5],
      [4, 9, 2.5],
    ],
  )
  // Bagnone: 791686823 (901.8 m) above the Paitino's mouth, 791686819 (838.2 m) below it.
  assert.deepEqual(
    [size(791686823), size(791686819)],
    [
      [4, 3, 1],
      [6, 4, 1.5],
    ],
  )
  // Bagnone: its river ways down to the Magra, 1160716254 (254.0 m) and 722794662 (162.5 m).
  assert.deepEqual(
    [size(1160716254), size(722794662)],
    [
      [4, 9, 2.5],
      [4, 9, 2.5],
    ],
  )
  // Redivalle: 791686782 (444.1 m) above the Fiumenta's mouth, 791686760 (423.9 m) below it.
  assert.deepEqual(
    [size(791686782), size(791686760)],
    [
      [6, 4, 1.5],
      [3, 5, 1.5],
    ],
  )
  // Redivalle: 791686950 (720.1 m) with LiDAR ground, 791686986 (805.4 m) on the 10 m DTM.
  assert.deepEqual(
    [size(791686950), size(791686986)],
    [
      [6, 4, 1.5],
      [4, 3, 1],
    ],
  )
  // Acquetta: 791686856 (627.4 m) with LiDAR ground, 791686875 (668.5 m) on the 10 m DTM.
  assert.deepEqual(
    [size(791686856), size(791686875)],
    [
      [6, 4, 1.5],
      [4, 3, 1],
    ],
  )
})

// Issue #24: the Gordana runs in its open gravel bed up to its loop west of Pontremoli; the Verde in
// the Rosaro's all its course; the Caprio at its mouth, then a wooded torrent; the Teglia is a
// wooded torrent to the Bacino della Rocchetta's tail; the Monia and the Magriola keep a named
// stream's 4 m; the Magra's line takes its 25 m of water. Each pair is the two ways either side of a
// threshold of water-sizes.ts, with its mean ground.
test("water: the Gordana, the Verde, the Caprio, the Teglia, the Monia, the Magriola and the Magra take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  // Gordana: 788274457 (275.3 m) its last way with a bed, 788274458 (277.9 m) its first under canopy.
  assert.deepEqual(
    [size(788274457), size(788274458)],
    [
      [7, 7, 2.5],
      [4, 3, 1],
    ],
  )
  // Gordana: its mouth way 788274362 (214.0 m) and the loop's 788274416 (261.7 m).
  assert.deepEqual(
    [size(788274362), size(788274416)],
    [
      [7, 7, 2.5],
      [7, 7, 2.5],
    ],
  )
  // Verde: 788545653 (232.0 m) from the Magra's side, 788545685 (296.2 m) to the part's north edge.
  assert.deepEqual(
    [size(788545653), size(788545685)],
    [
      [7, 7, 2.5],
      [7, 7, 2.5],
    ],
  )
  // Caprio: 791685039 (173.5 m) at its mouth in the river polygon, 791685031 (203.7 m) its first
  // wooded way, 791685260 (368.9 m) its last.
  assert.deepEqual(
    [size(791685039), size(791685031), size(791685260)],
    [
      [7, 7, 2.5],
      [6, 4, 1.5],
      [6, 4, 1.5],
    ],
  )
  // Teglia: 793968829 (180.4 m) at its mouth, 793968760 (331.9 m) the wooded last, 793968752
  // (350.7 m) the first named stream, 793968742 (353.0 m) above it.
  assert.deepEqual(
    [size(793968829), size(793968760), size(793968752), size(793968742)],
    [
      [6, 4, 1.5],
      [6, 4, 1.5],
      [4, 3, 1],
      [4, 3, 1],
    ],
  )
  // Monia: 791684907 (143.2 m) and its head 791685064 (316.6 m); Magriola's 788545699 (266.0 m).
  assert.deepEqual(
    [size(791684907), size(791685064), size(788545699)],
    [
      [4, 3, 1],
      [4, 3, 1],
      [4, 3, 1],
    ],
  )
  // The Magra's one way across the part, its bed the OSM river polygon's.
  assert.deepEqual(size(86161807), [25, 13.5, 2.5])
})

// Issue #26: Zeri's part. The Gordana's gorge keeps a named stream's 4 m under closed canopy and its
// valley bed below Zeri opens to the river's class; the Teglia's 4-13 km² show 4-6 m of rock in the
// gaps: a named stream's. Each pair is the two ways either side of GORDANA_OPEN_ABOVE (498.6 m)
// and the Teglia's reach ends, with the mean ground it reads.
test("water: the Gordana above its gorge and the Teglia in Zeri's part take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  // Gordana: 788274091 (488.6 m) its last way in the gorge, 788274102 (508.6 m) its first with a bed.
  assert.deepEqual(
    [size(788274091), size(788274102), size(788274114)],
    [
      [4, 3, 1],
      [7, 7, 2.5],
      [7, 7, 2.5],
    ],
  )
  // Teglia: 788273636 (444.7 m) its lowest way in the part, 788273607 (575.4 m) its highest.
  assert.deepEqual(
    [size(788273636), size(788273607)],
    [
      [4, 3, 1],
      [4, 3, 1],
    ],
  )
})

// Issue #25: each pair is the two ways either side of a threshold of water-sizes.ts, with the mean
// ground it reads: the Verde's heads (1,003 m) and its wide boulder bed (308 m, over Pontremoli's
// seam), the Magra's wooded headwaters (281 m), the Magriola's named heads (611 m), wooded reach
// (385 m) and own gravel bed (274 m, above the Magra's).
test("water: the Verde, the Magra and the Magriola above y 26000 take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  // Verde: 788545899 (1,017.1 m) the last head under canopy, 788545908 (989.6 m) the first with a
  // boulder bed, open since issue #26 (788546018, 807.4 m, the first of the open bed, 788546026,
  // 792.6 m, the last of the wide one); 788545716 (303.7 m) over the seam, 788545732 (312.1 m) the
  // first wholly above it.
  assert.deepEqual(
    [
      size(788545899),
      size(788545908),
      size(788546018),
      size(788546026),
      size(788545716),
      size(788545732),
    ],
    [
      [4, 3, 1],
      [7, 7, 2.5],
      [7, 7, 2.5],
      [7, 10, 2.5],
      [7, 7, 2.5],
      [7, 10, 2.5],
    ],
  )
  // Magra: 789858145 (696.1 m) its source way, 789857904 (381.6 m) the last of its headwaters,
  // 86161807 (180.0 m) the one way from Previdè on.
  assert.deepEqual(
    [size(789858145), size(789857904), size(86161807)],
    [
      [6, 4, 1.5],
      [6, 4, 1.5],
      [25, 13.5, 2.5],
    ],
  )
  // Magriola: 788546523 (636.5 m) the last named way, 788546406 (585.8 m) the first wooded;
  // 788546038 (391.1 m) the last wooded, 788546033 (379.4 m) the first in gravel; 788545725
  // (276.5 m) the last in its own gravel, 788545700 (271.6 m) the first on the Magra's.
  assert.deepEqual(
    [
      size(788546523),
      size(788546406),
      size(788546038),
      size(788546033),
      size(788545725),
      size(788545700),
    ],
    [
      [4, 3, 1],
      [6, 4, 1.5],
      [6, 4, 1.5],
      [7, 7, 2.5],
      [7, 7, 2.5],
      [4, 3, 1],
    ],
  )
})

// Issue #23: the Taverone runs in the river's bed from 32 km of watercourse draining into it and is
// a named stream's above; the Rosaro's streams are wooded torrents up to 1,026 m of mean ground and
// named streams' above. Each pair is the two ways either side of a threshold of water-sizes.ts,
// with what the threshold reads: the Taverone's km of watercourse, the Rosaro's mean ground.
test("water: the Taverone and the Rosaro above Bagnone's seam and y 13000 take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  const river = [7, 7, 2.5],
    wooded = [6, 4, 1.5],
    named = [4, 3, 1]
  // Taverone: 790836628 (34.3 km, 7.0 km²) above the road's boulder bed, 790836648 (29.6 km, 6.3 km²)
  // above the Canale Ferneda's mouth, the ways nearest the threshold either side.
  assert.deepEqual([size(790836628), size(790836648)], [river, named])
  // Taverone, its east branch at Comano: 790837413 (68.2 km, 15.7–16.4 km²) below the Torrente
  // Luscignano's mouth, 790837435 (26.7 km, 6.2–6.3 km²) above it, under closed canopy.
  assert.deepEqual([size(790837413), size(790837435)], [river, named])
  // Taverone: its gravel reach 790837385 (88.6 km, 21.6 km²), the branch 790836434 (62.3 km, 16.7
  // km² under canopy, a limit: it drains as much as 790837413's open bed), a head 790836854 (6.6 km).
  assert.deepEqual([size(790837385), size(790836434), size(790836854)], [river, river, named])
  // Rosaro: 790403970 (1,006.2 m, 5.4 km²) wooded, 790403977 (1,046.6 m, 1.7 km²) a named stream's.
  assert.deepEqual([size(790403970), size(790403977)], [wooded, named])
  // Rosaro: 790403888 (716.7 m, 12.8 km²) wooded, the head 790403967 (1,097.7 m).
  assert.deepEqual([size(790403888), size(790403967)], [wooded, named])
})

// Issue #21: the Torrente Parmignola, the regional border, is a 5 m channel between its banks all its
// course on the NC5 (146 sections 40 m apart: medians 5.5 m for its upper stream's ways, 4.6 for the
// middle's and 5.2 for the river's); a canal on the plain, under 5 m of mean ground (`PLAIN`), is 4 m
// (360 drawn sections over 37 ways, median 4.0, 2.8-7.2 m between the 10th and 90th percentile), a
// ditch there and a canal above it keep a stream's 2 m (the NC5 draws a ditch's channel at 82 of 169
// sections), and the Canale Lunense its 5 m. The pair is the two unnamed canals nearest the threshold:
// 135653576 (4.57 m of mean ground) and 135653584 (5.13 m).
test("water: the Torrente Parmignola and the Luni plain's canals take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  // Parmignola: 206629834 (103 m of ground) its head, 194259453 (63 m) and 194259545 (48 m) its
  // stream, 135653561 (7 m) its last way to the sea.
  assert.deepEqual([206629834, 194259453, 194259545, 135653561].map(size), [
    [5, 3.5, 1],
    [5, 3.5, 1],
    [5, 3.5, 1],
    [5, 3.5, 2.5],
  ])
  // Canals: 135653576 (4.57 m) under the threshold, 135653584 (5.13 m) over it.
  assert.deepEqual([135653576, 135653584].map(size), [
    [4, 3, 1],
    [2, 3, 1],
  ])
  // A ditch on the plain: 503040141, by Luni station (4.1 m); the Canale Lunense: 319646163 (2.5 m).
  assert.deepEqual([503040141, 319646163].map(size), [
    [2, 3, 1],
    [5, 3.5, 1],
  ])
})

// Issue #21: the Magra's estuary (OSM relation 21151807, water=river) is wide water across its
// polygon: 24 sections 250 m apart along the Magra's line below y −8183, square to the line, read
// 124-340 m (median 170 m) from the polygon's edges. The line keeps the Magra's 25 m for its carve
// and its reach (`w` is one number a way, and the Magra is one way from Aulla to the sea), while
// the water's depth and current read the flow width its vertices in the polygon carry (`Water.span`,
// src/tools/water-span.ts): the widest circle of the polygon that holds the vertex, less its
// islands.
test("water: the Magra's estuary is 124-340 m across its polygon, its line the river's 25 m, its vertices' flow width the polygon's", () => {
  const magra = WHOLE.water.find((w) => w.id === 23497642)!
  const index = WHOLE.water.indexOf(magra)
  const polygons = WHOLE.areas.filter((a) => a.kind === "river" && a.waters?.includes(index))
  assert.ok(polygons.length > 0, "the Magra runs in a river polygon")
  assert.deepEqual([magra.w, magra.bed], [25, 13.5])
  const inside = (x: number, y: number) => polygons.some((p) => inRings(p.rings, x, y))
  const widths: Array<number> = []
  let along = 0,
    next = 0
  for (let k = 0; k + 1 < magra.z.length; k++) {
    const ax = magra.pts[2 * k]!,
      ay = magra.pts[2 * k + 1]!,
      length = Ops.hypot(magra.pts[2 * k + 2]! - ax, magra.pts[2 * k + 3]! - ay)
    if (length < 1e-6) continue
    const ux = (magra.pts[2 * k + 2]! - ax) / length,
      uy = (magra.pts[2 * k + 3]! - ay) / length
    for (; next <= along + length; next += 250) {
      const x = ax + ux * (next - along),
        y = ay + uy * (next - along)
      if (y > -8183) continue
      const at = (t: number) => inside(x - uy * t, y + ux * t)
      let near: number | undefined
      for (let d = 0; d <= 30 && near === undefined; d += 0.5)
        near = at(d) ? d : at(-d) ? -d : undefined
      if (near === undefined) continue
      let lo = near,
        hi = near
      while (lo > -600 && at(lo - 0.5)) lo -= 0.5
      while (hi < 600 && at(hi + 0.5)) hi += 0.5
      widths.push(hi - lo + 0.5)
    }
    along += length
  }
  const median = [...widths].sort((p, q) => p - q)[Math.floor(widths.length / 2)]!
  assert.ok(widths.length >= 20, `${widths.length} sections`)
  assert.ok(Math.min(...widths) > 100 && Math.max(...widths) < 360, `${widths} m`)
  assert.ok(median > 150 && median < 200, `median ${median} m`)
  // The flow width of the Magra's vertices where it drains 1,640 km² and over, the estuary's: 47
  // vertices, 131-343 m, 221 m at the median (the polygon's 170 m chord and its islands' share), never
  // under the line's 25 m.
  const spans = magra.area.flatMap((area, k) =>
    area >= 1640 && (magra.span?.[k] ?? magra.w) > magra.w ? [magra.span![k]!] : [],
  )
  const spanMedian = [...spans].sort((p, q) => p - q)[Math.floor(spans.length / 2)]!
  assert.ok(spans.length >= 40, `${spans.length} vertices in the estuary`)
  assert.ok(spanMedian > 200 && spanMedian < 240, `median flow width ${spanMedian} m`)
  assert.ok(Math.min(...spans) > 100, `narrowest flow width ${Math.min(...spans)} m`)
})

// Regression (issue #21): in a 25 m line the Magra's spate (0.6 m³/s per km²) stood 6.76 m deep
// where it drains 1,664 km², 5.46 m over its bed of −1.3 m at the Ponte della Colombiera, over the
// decks of the bridges across the estuary (1.0-2.6 m). In its polygon's width it stands 1.6-2.7 m
// deep (2.05 m at the median): 0.3-1.4 m a.s.l. (0.75 m at the median), under the decks of the
// estuary's bridges.
test("water: the Magra's spate in the estuary stands under 1.5 m a.s.l., 1.5-2.8 m deep, where it drains 1,640 km² and over", () => {
  const magra = WHOLE.water.find((w) => w.id === 23497642)!
  const ch = channelOf(magra)
  const levels: Array<number> = [],
    depths: Array<number> = []
  magra.area.forEach((area, k) => {
    if (area < 1640 || (magra.span?.[k] ?? magra.w) <= magra.w) return
    const depth = ch.stage[k]! * Ops.pow(SPATE, STAGE)
    depths.push(depth)
    levels.push(Math.max(ch.bed[k]! + depth, SEA_LEVEL))
  })
  assert.ok(levels.length >= 20, `${levels.length} vertices`)
  assert.ok(Math.max(...levels) < 1.5, `the spate stands ${Math.max(...levels)} m a.s.l.`)
  assert.ok(
    Math.min(...depths) > 1.5 && Math.max(...depths) < 2.8,
    `${Math.min(...depths)}-${Math.max(...depths)} m deep`,
  )
})

// The flow width (`Water.span`) is read here on every 5th vertex of the pieces and every vertex of
// the Magra's.
test("water: a vertex's flow width is its line's w, or its river polygon's width where that is wider", () => {
  let checked = 0,
    widened = 0
  const polygons = new Map<
    number,
    Array<{ rings: ReadonlyArray<ReadonlyArray<number>>; width: (x: number, y: number) => number }>
  >()
  WHOLE.areas.forEach((a) => {
    if (a.kind !== "river" || a.waters === undefined) return
    const polygon = { rings: a.rings, width: polygonWidth(a.rings) }
    for (const i of a.waters) polygons.set(i, [...(polygons.get(i) ?? []), polygon])
  })
  WHOLE.water.forEach((w, i) => {
    const mine = polygons.get(i) ?? []
    if (w.span === undefined) return
    assert.equal(w.span.length, w.pts.length / 2, `water ${w.id}: a width per vertex`)
    w.span.forEach((s, k) => {
      const x = w.pts[2 * k]!,
        y = w.pts[2 * k + 1]!
      assert.ok(s >= w.w, `water ${w.id} vertex ${k}: ${s} m under its line's ${w.w} m`)
      const among = mine.filter((p) => inRings(p.rings, x, y))
      if (s > w.w) widened++
      if (s > w.w)
        assert.ok(among.length > 0, `water ${w.id} vertex ${k} widened outside its polygons`)
      if (k % 5 !== 0 && w.id !== 23497642) return
      checked++
      const widest = Math.max(w.w, ...among.map((p) => p.width(x, y)))
      assert.ok(
        Math.abs(s - widest) <= 0.05 + 1e-9,
        `water ${w.id} vertex ${k}: ${s} m, its polygon's ${widest} m`,
      )
    })
  })
  assert.ok(widened > 2000, `${widened} vertices widened`)
  assert.ok(checked > 500, `${checked} vertices checked`)
})

test("water: catchments grow downstream; the Lucido drains 47 km² where it meets the Aulella, the Rosaro crosses y 13000 with 14.5, the Aulella drains 202 at Fivizzano's west edge and 318 at its mouth, the Bardine 65 at its", () => {
  for (const w of WHOLE.water)
    w.area.forEach((a, k) =>
      assert.ok(k === 0 || a >= w.area[k - 1]!, `water ${w.id} shrinks at ${k}`),
    )
  // Regression: a tributary's mouth read the receiving river's node, so a trickle's last vertex took
  // the river's 45 km². A jump over the last segment is that fault where the water it joins reads
  // as much there or more (none joined, it reads 0); one it reads less than can be no area of its,
  // but a D8 path crossing the last segment on a plain: the ditch 812989995 by Santo Stefano di Magra
  // gathers 1.47 km² 86 m before its end, on a last segment of 105 m, where the ditch 896202894 it
  // joins reads 0.
  const joined = new Map<string, number>()
  for (const w of WHOLE.water)
    for (let k = 0; k + 1 < w.area.length; k++) {
      const key = `${w.pts[2 * k]},${w.pts[2 * k + 1]}`
      joined.set(key, Math.max(joined.get(key) ?? 0, w.area[k]!))
    }
  for (const w of WHOLE.water) {
    const [before, mouth] = w.area.slice(-2)
    const receiver = joined.get(`${w.pts.at(-2)},${w.pts.at(-1)}`) ?? 0
    if (before !== undefined)
      assert.ok(
        mouth! <= 1.5 * before + 1 || receiver < mouth!,
        `water ${w.id}: ${before} km² jumps to ${mouth} at its mouth, the water it joins ${receiver}`,
      )
  }
  const lucido = WHOLE.water.filter((w) => w.name === "Torrente Lucido" && w.kind === "river")
  const mouth = Math.max(...lucido.map((w) => w.area.at(-1)!))
  assert.ok(Math.abs(mouth - 47) < 2, `the Lucido drains ${mouth} km²`)
  // Regression: the Rosaro's heads beyond y 13000 were sized as the Soliera gauge's 208 km² less
  // what the map's D8 gathers, 26.2 km², near twice the 14.7 a D8 on the MS 10 m DTM gives them.
  // Then Bagnone's part grew the grid past y 13000 and its entry there came in nowhere: the Rosaro
  // came into play with the 5.08 km² of the grid's ground alone (issue #22). Since Comano's part
  // (issue #23) the heads are the grid's own ground and no entry brings them: the Rosaro crosses
  // y 13000, Fivizzano's north edge, with the 14.5 km² a D8 on the MS 10 m DTM gives it there.
  const head = Math.max(
    ...WHOLE.water
      .filter((w) => w.name === "Torrente Rosaro")
      .flatMap((w) =>
        w.area.filter((_, k) => k > 0 && w.pts[2 * k - 1]! > 13000 && w.pts[2 * k + 1]! <= 13000),
      ),
  )
  assert.ok(Math.abs(head - 14.5) < 0.5, `the Rosaro crosses y 13000 with ${head} km²`)
  // ARPAL gives the gauge 208 km²; the DTMs' own basins are smaller (the MS 10 m DTM's 200.7 at
  // Soliera), and the map's ground and the streams OFF_MAP brings in give 199.9 there, and 202.5
  // where it crosses Fivizzano's west edge, by which it left the play area before Aulla's part
  // (issue #19). It read 199.4 there, and 313.1 at its mouth, until the Fosso Carpineto brought its
  // 1.7 km² across the notch's edge at x 6000 and the Rosaro the ground beside its heads that the
  // grid's edge drained out and the D8 brings back (issue #22).
  const aulella = WHOLE.water.filter((w) => w.name === "Torrente Aulella")
  const seam = PARTS.find((p) => p.key === "fivizzano")!.rects[0]![0]
  const crossing = Math.max(
    ...aulella.flatMap((w) =>
      w.area.filter((_, k) => k > 0 && w.pts[2 * k - 2]! >= seam && w.pts[2 * k]! < seam),
    ),
  )
  assert.ok(Math.abs(crossing - 202.5) < 3, `the Aulella crosses x ${seam} with ${crossing} km²`)
  // ARPAL's gauge at Soliera, 4 km below Gragnola and below the Rosaro's mouth: the DTMs' own basins
  // are smaller than the gauge's 208 km² (the MS 10 m DTM's D8 gives 200.7), and the map reads the
  // Aulella 199.9 at the gauge's sample (-5119, 4715), within 0.5 % of the D8 and 4 % under the
  // gauge. The Rosaro, the one tributary above it that comes from Comano's part, ends there with
  // its own 83 km², 40 % of the gauge's basin.
  const atGauge = Math.max(
    ...aulella.flatMap((w) =>
      w.area.filter((_, k) => Ops.hypot(w.pts[2 * k]! + 5119, w.pts[2 * k + 1]! - 4715) < 30),
    ),
  )
  assert.ok(
    Math.abs(atGauge - 200.7) < 3 && atGauge > 0.95 * 208 && atGauge < 208,
    `the Aulella drains ${atGauge} km² at the Soliera gauge, the D8's 200.7 and ARPAL's 208`,
  )
  const rosaroMouth = Math.max(
    ...WHOLE.water.filter((w) => w.name === "Torrente Rosaro").map((w) => w.area.at(-1)!),
  )
  assert.ok(Math.abs(rosaroMouth - 83) < 3, `the Rosaro meets the Aulella with ${rosaroMouth} km²`)
  // A D8 on the MS 10 m DTM gives it 319.3 km² 100 m above its mouth in the Magra at Aulla, and
  // 200.7 at Soliera: the map reads 318.5 and 199.9, within 0.4 % of it (the Autorità di bacino del
  // Magra gives the Aulella 317.6 km², Piano stralcio "Assetto idrogeologico", Relazione generale,
  // D.C.I. n. 3 of 29/06/2016, p. 27).
  const atMagra = Math.max(...aulella.map((w) => w.area.at(-1)!))
  assert.ok(Math.abs(atMagra - 318.5) < 3, `the Aulella meets the Magra with ${atMagra} km²`)
  // Regression: fosdinovo's north edge cut the Bardine 100 m short of the notch, and its basin
  // drained out up the Canale del Torchio to the box's west edge: the Bardine left with 117.3 km²,
  // its own 58.1 twice and the Torchio's 0.8 (issue #18). It left with 59.0; whole to its mouth in
  // the Aulella (Aulla's part, issue #19), it gains its last 0.4 km of valley and the heads of the
  // Canale del Torchio, the Fosso Acqua Chiara and the Fosso di Faeta west of x −11500, which the
  // grown box holds. Sarzana's part (issue #20) brings the ground west of x −11500 south of y 3900, a
  // notch before whose outlet drained the ground beside it, and the Bardine 2.3 km² of its heads.
  const bardine = Math.max(
    ...WHOLE.water.filter((w) => w.name === "Torrente Bardine").map((w) => w.area.at(-1)!),
  )
  assert.ok(Math.abs(bardine - 65.3) < 2, `the Bardine meets the Aulella with ${bardine} km²`)
  // Regression: fivizzano's west edge cut the Aulella 700 m short of the notch, the fill made its
  // trench a lake for 10 km, and D8 ran the river across it down a 2 m side stream by Soliera (way
  // 140780331, 108.5 km²) and, by Gragnola, Il Canalaccio (55.4); the Torchio drained the Bardine's
  // 59.2 out to the box's west edge.
  const most = (keep: (w: (typeof WHOLE.water)[number]) => boolean) =>
    Math.max(...WHOLE.water.filter(keep).flatMap((w) => w.area))
  assert.ok(most((w) => w.id === 140780331) < 1, "the side stream by Soliera")
  assert.ok(most((w) => w.name === "Il Canalaccio") < 6, "Il Canalaccio")
  // Loosened from 2: the Torchio's head and the Fosso Acqua Chiara's west of x −11500, 1.6 km² the
  // grown box brought in with Aulla's part, take it from 0.82 to 2.45, and the notch south of it,
  // ground since Sarzana's part, to 4.39: still far from the Bardine's.
  assert.ok(most((w) => w.name === "Canale del Torchio") < 5, "the Canale del Torchio")
})

type Piece = (typeof WHOLE.water)[number]

/** The vertex of `w` at (x, y), −1 where none is. */
const vertexAt = (w: Piece, x: number, y: number) =>
  w.z.findIndex((_, k) => w.pts[2 * k] === x && w.pts[2 * k + 1] === y)

/** The pieces of the water named `name`. */
const named = (name: string) => WHOLE.water.filter((w) => w.name === name)

/** The most the pieces of `name` read where they cross y = `y` southward, km². */
const crossing = (name: string, y: number) =>
  Math.max(
    ...named(name).flatMap((w) =>
      w.area.filter((_, k) => k > 0 && w.pts[2 * k - 1]! > y && w.pts[2 * k + 1]! <= y),
    ),
  )

// Regression: the Magra and the Taverone came in over the box's north edge with nothing, so the
// Magra left the play area with 412.6 km² and the Taverone met it with 33.9 (issue #19). Then
// Bagnone's part grew the grid past y 13000, OFF_MAP's points there lay inside it, and they came in
// nowhere again: the Magra came into the play area with 4.27 km² and the Taverone with 12.8 (#22).
// Pontremoli's part (#24) filled the notch the Magra's entry lay on (−14776, 14000, 418.2 km²), and
// the Magra rises in the grid (the Cisa part's, #25) and its source's ground drains to it: no entry
// brings it, it is the Canale di Ronco's and the Fosso del Morasco's, which meet at (−12757, 30369).
// Comano's part (issue #23) fills the grid up to y 24000 east of x −4000: the Taverone rises in play
// and no entry of OFF_MAP brings it, so its area is the grid's ground along its whole course.
test("water: the Magra and the Taverone bring their heads: the Magra crosses y 26000 with 54 km², the Taverone crosses x −4500 with 68, 87 1.3 km above its mouth; the Magra 937 at y 3900", () => {
  // A D8 on a 10 m DEM (the build's tiles and the MS 10 m DTM) gives the Magra 54.13 km² where it
  // crosses y 26000, as it gave it as an entry there (off-map.ts's OFF_MAP) before the Cisa
  // part grew the grid past it: the map's own ground gathers 53.96 there now. It gives the Taverone
  // 67.9 where it crosses x -4500, Bagnone's east edge before Comano's part, the 68.2 the map's
  // ground alone gathers there now.
  const magra = crossing("Fiume Magra", 26000)
  assert.ok(Math.abs(magra - 54.1) < 0.5, `the Magra crosses y 26000 with ${magra} km²`)
  const main = WHOLE.water.find((w) => w.id === 700556145)!
  const taverone = Math.max(
    ...main.area.filter(
      (_, k) => k > 0 && main.pts[2 * k - 2]! > -4500 && main.pts[2 * k]! <= -4500,
    ),
  )
  assert.ok(Math.abs(taverone - 67.9) < 0.5, `the Taverone crosses x -4500 with ${taverone} km²`)
  // It rises in play: its head is a rivulet under 0.1 km², not an entry, and no piece of it starts
  // on the outline's cut with an area.
  const heads = named("Torrente Taverone").filter((w) => w.area[0]! < 0.1)
  assert.ok(heads.length >= 3, `${heads.length} heads of the Taverone rise under 0.1 km²`)
  // The 10 m DTM's D8 gives 86.7 km² where its way from the edge ends, and the Autorità di bacino del
  // Magra 87.2 to the Taverone (Piano stralcio "Assetto idrogeologico", Relazione generale, D.C.I.
  // n. 3 of 29/06/2016, p. 27), the Civiglia, which joins it 84 m above its mouth, left out. It read
  // 82.5 while the map's 4 m grid drained 3.4 km² of the land by its entry out across the box's
  // edge, which OFF_MAP's entries left out before Bagnone's part.
  const end = main.area.at(-1)!
  assert.ok(Math.abs(end - 86.7) < 2, `the Taverone drains ${end} km² 1.3 km above its mouth`)
  // A D8 on a 10 m DEM (the build's tiles over the grid, the MS 10 m DTM beyond it, 2026-12-10, the
  // Zeri part's grid) gives 937.55 km² at (−14430, 3900), where the Magra left the play area before
  // Sarzana's part made it a seam (issue #20; the gauge at Calamazza, a little downstream, 932 by
  // sources not checked), and the map reads 936.03, 0.16 % under it. With the part before it read
  // 930.06 (the D8 of that part gave 930.5): the Gordana, the Teglia, the Orsara and the Betigna came
  // in as heads (off-map.ts) and now the grid holds their basins, so the Magra at (−14776, 14000)
  // reads 421.39 (the D8's 421.82) where it read 414.4. It
  // read 918.0 while OFF_MAP left out the ground the grid's edge drains out and the rivulets that
  // join the Taverone and the Rosaro beyond the play area (issue #22), and 928.9 with Pontremoli's
  // part, whose grid holds the heads and takes the Magra in at y 26000.
  const seam = crossing("Fiume Magra", 3900)
  assert.ok(Math.abs(seam - 937.5) < 5, `the Magra crosses y 3900 with ${seam} km²`)
})

// Issue #24: the Torrente Bagnone no longer leaves the play area at x −13500: it runs on in
// Pontremoli's part and meets the Magra at (−14849, 14198), where the Magra's pieces end on it.
test("water: the Torrente Bagnone meets the Magra with 60 km² of its 59", () => {
  // The Autorità di bacino del Magra gives the Bagnone 59 km² (Piano stralcio "Assetto
  // idrogeologico", Relazione generale, D.C.I. n. 3 of 29/06/2016, p. 27), and a D8 on a 10 m DEM
  // (the MS 10 m DTM) 59.9 above its mouth: the map reads the same, its 4 m grid and the entry's
  // 12 m inset cancelling here.
  const mouths = named("Torrente Bagnone").flatMap((b) =>
    named("Fiume Magra").flatMap((m) =>
      vertexAt(m, b.pts.at(-2)!, b.pts.at(-1)!) > 0 ? [b.area.at(-1)!] : [],
    ),
  )
  assert.equal(mouths.length, 1, "the Bagnone meets the Magra once")
  assert.ok(Math.abs(mouths[0]! - 59.9) < 2, `the Bagnone meets the Magra with ${mouths[0]} km²`)
})

/** The rounding of the grid's heights (whole decimetres), m, and a float's slack. */
const ROUND = 0.05 + 1e-9

/** The lake of `name` in the map's areas, with the heights of the nodes inside its ring (decimetres read as metres). */
const lakeNamed = (name: string) => {
  const lake = WHOLE.areas.find((a) => a.kind === "lake" && a.name === name)
  assert.ok(lake?.level !== undefined, `${name} is a lake with a level`)
  const hm = WHOLE.heightmap,
    ring = lake.rings
  const xs = ring[0]!.filter((_, k) => k % 2 === 0),
    ys = ring[0]!.filter((_, k) => k % 2 === 1)
  const heights: Array<number> = []
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += hm.cell)
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += hm.cell) {
      if (ring.filter((r) => inRing(x, y, r)).length % 2 === 0) continue
      const i = Math.round((x - hm.x0) / hm.cell),
        j = Math.round((y - hm.y0) / hm.cell)
      heights.push(hm.data[j * hm.cols + i]! / 10)
    }
  return { level: lake.level, ring: ring[0]!, heights }
}

// Issue #23: Lago Paduli, the Lagastrello reservoir (OSM relation 1363347, no `ele`), is flat at its
// level: one level over its ring, its nodes carved under it or left as a bank 1 m over it, but its
// edge's. The surface model of 2021 and the 10 m DTM read its water 1,147.9-1,156.5 m, 1,150.2 m at
// the median, and its edge's lowest node, its spill, 1,149.7 m, which the level takes (`levelOf`).
// The issue says about 1,150 m; Wikipedia gives about 1,157 m and a 38.6 ha lake, where OSM's ring
// holds 28.3 ha, and no height of the surface model supports the 7 m (left open). Lago Padule
// (93986030) and Lago Lungo (145113816) read flat on LiDAR, 1,166.8 and 1,182.7 m; Lago Squincio
// (46848921), 11 of whose 24 vertices lie in play, is kept whole at 1,241.5 m, under the 1,242.1 m
// the 10 m DTM reads at its median.
test("water: Lago Paduli, Lago Padule, Lago Lungo and Lago Squincio stand at one level each, flat over their ring", () => {
  for (const [name, real, tolerance] of [
    ["Lago Paduli", 1150, 0.5],
    ["Lago Padule", 1166.8, 0.2],
    ["Lago Lungo", 1182.7, 0.2],
    ["Lago Squincio", 1242.1, 1],
  ] as const) {
    const { level, heights } = lakeNamed(name)
    assert.ok(Math.abs(level - real) <= tolerance, `${name} stands at ${level} m, not ${real}`)
    assert.ok(heights.length > 100, `${name} holds ${heights.length} nodes`)
    // Only its edge nodes, which the carve raises to the level (by a rounding at most, but the
    // level is no higher than the spill, so the ground there may read up to a metre over), stand
    // between the water and a bank: 0.4 % of Paduli's ring, 3.8-6.4 % of the others'.
    const between = heights.filter((z) => z > level + ROUND && z < level + 1 - ROUND).length
    assert.ok(
      between / heights.length < 0.08,
      `${name}: ${between} of ${heights.length} nodes between its level ${level} and a bank over it`,
    )
    // Held: carved down to its floor, 3 m under the level at most, and most of the ring is water.
    assert.ok(Math.min(...heights) >= level - 3 - ROUND, `${name}: carved under ${level - 3} m`)
    const wet = heights.filter((z) => z <= level + ROUND).length / heights.length
    assert.ok(wet > 0.6, `${name}: ${(100 * wet).toFixed(0)} % of its ring's nodes hold water`)
  }
  // Lago Squincio straddles the regional border: the build keeps its whole ring (the terrain holds
  // Emilia-Romagna's ground there, so its level and its carve are the lake's), 11 of its vertices in
  // play and the rest beyond the outline, which walls the player off from the far shore.
  const { ring } = lakeNamed("Lago Squincio")
  let inside = 0
  for (let k = 0; k < ring.length; k += 2)
    if (MAP.outline.filter((r) => inRing(ring[k]!, ring[k + 1]!, r)).length % 2 === 1) inside++
  assert.equal(inside, 11, "11 of Lago Squincio's vertices lie in play")
  assert.ok(ring.length / 2 > inside, "the rest of its ring lies beyond the outline")
  // Lago Paduli is the 1,150 m reservoir of the issue: its ring is over 1 km long.
  const paduli = lakeNamed("Lago Paduli").ring
  const ys = paduli.filter((_, k) => k % 2 === 1)
  assert.ok(Math.max(...ys) - Math.min(...ys) > 1000, "Lago Paduli's ring is 1.1 km long")
})

// Issue #26: Lago degli Aracci and Lago Peloso by the Zum Zeri ski area, Lago Grande by Monte Gottero
// and the Villaggio's artificial pond are OSM water=pond polygons, and each stands at the level of
// the water the LiDAR (Zeri's, 2010) reads over it: Aracci 1,170.4 m (the median of its nodes 1,170.6),
// the Villaggio's pond 1,193.3, Peloso 1,240.1 (its spill, 1,240.2 the median of 155 nodes read flat
// within 0.9 m) and Lago Grande 1,521.4 (its spill, the median 1,522.3). OSM's `ele` is 1,168 m on the
// Aracci (2.4 m under the LiDAR's, not taken), 1,244 m on Peloso (3.8 m over every node the lake
// holds: it stood there, its shore raised round a pond at 1,240) and 1,550 m on Lago Grande (27 m
// over every node it holds, 1,521.4-1,527.1 m).
test("water: Lago degli Aracci, the Villaggio's pond, Lago Peloso and Lago Grande stand at the water the LiDAR reads over them, their shores not raised over it", () => {
  for (const [name, real, tolerance] of [
    ["Lago degli Aracci", 1170.6, 0.5],
    ["Laghetto artificiale del Villaggio Aracci", 1193.5, 0.5],
    ["Lago Peloso", 1240.2, 0.5],
    ["Lago Grande", 1522.3, 1.5],
  ] as const) {
    const { level, heights } = lakeNamed(name)
    assert.ok(Math.abs(level - real) <= tolerance, `${name} stands at ${level} m, not ${real}`)
    // It holds water: a node of its ring carved under the level (Lago Grande lies on a slope, 39 %
    // of its nodes wet, the rest the bank over its spill).
    assert.ok(
      heights.some((z) => z < level - ROUND),
      `${name} holds no water at ${level} m`,
    )
  }
})

// Regression: the Torrente Dorgia's 1.8 km² came in over the west edge in OFF_MAP, though no piece
// of it is in play (it runs down La Spezia's side to the gulf), so the build added it nowhere and
// nothing failed (issue #20). Then Bagnone's part grew the grid past the north edge's entries, and
// the check passed them by as off the box's edge (issue #22). Pontremoli's part listed the Torrente
// Pilaca twice, and the check read the larger entry's area off the name's maximum: the second entry
// reached no water in play, and nothing failed (issue #24). Then the Cisa part moved the Gordana's,
// the Teglia's, the Orsara's and the Betigna's entries from x −24700 to x −26000, 1.3 km beyond the
// play area: a piece of the name a long way down read the area whatever became of the entry on its
// way, so an entry no piece starts at is read where its stream reaches the play area, at the piece
// whose first sample is nearest it. Each entry is read at the piece that starts within 10 m of its
// point, where its area comes in; an entry beyond the outline has none, and stands alone under its
// name (the Fosso Carpineto, the Vara and the Durasca). The Zeri part (#26) grew the grid over the
// Gordana's, the Teglia's, the Orsara's, the Betigna's and the Verde's entries, which add nothing
// there and are gone (off-map.test.ts checks every entry lies on an edge of the grid).
test("water: every stream OFF_MAP brings into Lunigiana is in play, and reads its area", () => {
  for (const { name, at, km2 } of OFF_MAP.lunigiana) {
    const pieces = named(name),
      starting = pieces.filter((w) => Ops.hypot(w.pts[0]! - at[0], w.pts[1]! - at[1]) <= 10)
    if (starting.length === 0)
      assert.equal(
        OFF_MAP.lunigiana.filter((entry) => entry.name === name).length,
        1,
        `${name} at (${at}) starts no piece, so it must be the only entry under its name`,
      )
    const nearest = pieces.reduce((a, b) =>
      Ops.hypot(b.pts[0]! - at[0], b.pts[1]! - at[1]) <
      Ops.hypot(a.pts[0]! - at[0], a.pts[1]! - at[1])
        ? b
        : a,
    )
    const most = Math.max(...(starting.length > 0 ? starting : [nearest]).flatMap((w) => w.area))
    assert.ok(
      most >= km2,
      `${name} at (${at}) reads ${most} km² in play, under the ${km2} it brings`,
    )
  }
})

/** Where the Vara meets the Magra at Fornola: its last piece, ending on vertex `k` of the Magra's `into`. */
const fornola = () => {
  const ends = named("Fiume Vara").flatMap((mouth) =>
    named("Fiume Magra").flatMap((into) => {
      const k = vertexAt(into, mouth.pts.at(-2)!, mouth.pts.at(-1)!)
      return k > 0 ? [{ mouth, into, k }] : []
    }),
  )
  assert.equal(ends.length, 1, "the Vara meets the Magra once")
  return ends[0]!
}

// Issue #20: the Vara comes in from beyond the box's west edge (off-map.ts's OFF_MAP) and
// meets the Magra at Fornola.
test("water: the Vara brings its 552 km² over the west edge and meets the Magra with 603; the Magra reaches the sea with 1,696 of its 1,700", () => {
  // The Vara's first piece starts where the play area's outline cuts it, inside the box: the
  // 552.6 km² a D8 on Liguria's DTM and the MS 10 m DTM gives it where it crosses the box's west
  // edge (x −24000, Pontremoli's part, issue #24; 552.4 at x −23100 before it), and the 4.0 km² of
  // the grid's own ground in between; that edge is the Cisa part's too, so the entry stands.
  const first = named("Fiume Vara").find((w) => outlineDistance(w.pts[0]!, w.pts[1]!) < 1)
  assert.ok(first !== undefined, "a piece of the Vara starts on the play area's outline")
  assert.ok(Math.abs(first.area[0]! - 556.6) < 2, `the Vara brings ${first.area[0]} km²`)
  // The Autorità di bacino del Magra's PGRA gives the Vara about 600 km² at the Magra, and the
  // D8 on Liguria's DTM 605.6: its last piece ends on a vertex of the Magra's, which adds it.
  const { mouth, into, k } = fornola()
  const varaIn = mouth.area.at(-1)!
  assert.ok(Math.abs(varaIn - 605.6) < 5, `the Vara meets the Magra with ${varaIn} km²`)
  const below = into.area.slice(k + 1).find((a) => a > into.area[k - 1]! + 1)
  assert.ok(
    below !== undefined && Math.abs(below - (into.area[k - 1]! + varaIn)) < 1,
    `the Magra ${into.area[k - 1]} km² above Fornola, ${below} below`,
  )
  // The Autorità di bacino gives the Magra about 1,700 km² at its mouth, 1,000 of them Tuscan and
  // 700 Ligurian (1,698.5 in the Piano stralcio's Relazione generale, 2016). It left the play area
  // at y −8500, 4.8 km above its mouth, with 1,632.8 before the coast's part (issue #21). A D8 on a
  // 10 m DEM (the build's tiles over the grid, the MS 10 m DTM beyond it; Liguria's Vara beyond the
  // tiles is nodata, an outlet) gives the Magra without the Vara 1,088.28 km² at (−13400, −8650),
  // and the Vara brings the 556.6 above: 1,644.9. The map crosses y −8500 with 1,642.24 (0.16 %
  // under) and reaches the sea at (−11280, −12780) with 1,696.42, 0.12 % under the basin: the part
  // before read 1,637.0 and 1,691.2, 0.4 % under, with the Gordana, the Teglia, the Orsara and the
  // Betigna coming in as heads and the Zeri part's grid (issue #26) holding their basins now.
  const mouthArea = Math.max(...named("Fiume Magra").map((w) => w.area.at(-1)!))
  assert.ok(
    Math.abs(mouthArea - 1698.5) < 5 && mouthArea < 1698.5,
    `the Magra reaches the sea with ${mouthArea} km²`,
  )
  const through = crossing("Fiume Magra", -8500)
  assert.ok(Math.abs(through - 1644.9) < 5, `the Magra crosses y −8500 with ${through} km²`)
})

/** How far round Fornola the confluence's water is read, m: the plain from Ceparana to Santo Stefano di Magra and Arcola. */
const CONFLUENCE = 3000

// Issue #20's acceptance: the Vara meets the Magra on a plain at 2–10 m (Liguria's DTM, whole
// metres the build's unround smooths), where the water falls a few decimetres a kilometre.
// Regression: a braid of the Vara at (−21347, 1960), rejoining it over the end of the way it
// continues, stood 0.5 m over its first vertex (24.9 m after 24.4).
test("water: the Vara–Magra confluence at Fornola is monotone, each water meeting the one it joins at its level, with no perched water", () => {
  const { mouth, into, k } = fornola()
  assert.equal(mouth.z.at(-1), into.z[k], "the Vara meets the Magra at its level")
  const cx = into.pts[2 * k]!,
    cy = into.pts[2 * k + 1]!
  const round = (x: number, y: number) => Ops.hypot(x - cx, y - cy) <= CONFLUENCE
  // The water round it, and the Vara's down its whole course in the box, its braids too.
  const here = WHOLE.water.filter(
    (w) => w.name === "Fiume Vara" || w.z.some((_, v) => round(w.pts[2 * v]!, w.pts[2 * v + 1]!)),
  )
  // Perched is the build's rule (`dropPerched` in tools/water.ts): a surface more than PERCH over
  // its bed's top, where it runs on the plain's own ground. In a river polygon or a lake their carve
  // sets the ground under it, and a vertex in a wider water's channel is that water's.
  const areas = WHOLE.areas.filter((a) => isWaterArea(a.kind))
  const onPlain = (w: Piece, x: number, y: number) =>
    !areas.some((a) => a.rings.filter((r) => inRing(x, y, r)).length % 2 === 1) &&
    !here.some(
      (o) =>
        o.w > w.w &&
        o.z.some(
          (_, v) =>
            v + 1 < o.z.length &&
            segmentDistance(
              {
                ax: o.pts[2 * v]!,
                ay: o.pts[2 * v + 1]!,
                bx: o.pts[2 * v + 2]!,
                by: o.pts[2 * v + 3]!,
              },
              x,
              y,
            ) <=
              o.w / 2 + 1,
        ),
    )
  const faults: Array<string> = []
  for (const w of here) {
    w.z.forEach((z, v) => {
      if (v > 0 && z > w.z[v - 1]!) faults.push(`${w.id} rises to ${z} at vertex ${v}`)
      const x = w.pts[2 * v]!,
        y = w.pts[2 * v + 1]!
      if (round(x, y) && z > w.floor[v]! + w.depth / 2 + PERCH && onPlain(w, x, y))
        faults.push(
          `${w.id} perched at (${x}, ${y}): ${z} over its bed at ${w.floor[v]!.toFixed(2)}`,
        )
    })
    // Each water ending on another's vertex meets it at its level, in whole decimetres.
    for (const o of WHOLE.water) {
      const v = o === w ? -1 : vertexAt(o, w.pts.at(-2)!, w.pts.at(-1)!)
      if (v >= 0 && v + 1 < o.z.length && Math.abs(o.z[v]! - w.z.at(-1)!) > 0.1 + 1e-9)
        faults.push(`${w.id} meets ${o.id} at ${w.z.at(-1)}, ${o.z[v]} there`)
    }
  }
  assert.deepEqual(faults, [])
  assert.ok(here.length > 5, `${here.length} pieces round the confluence`)
})

/** The Magra's and the Vara's water under this level lies on the plain they meet on, m: Fornola's 12.3 m and on down. */
const PLAIN = 15
/** The lattice the plain's polygons are read on, m. */
const STEP = 16

/** The nearest of `reaches` to (x, y) (one at least), and where along it. */
const nearestReach = <R extends { ax: number; ay: number; bx: number; by: number }>(
  reaches: ReadonlyArray<R>,
  x: number,
  y: number,
) => {
  let best = { reach: reaches[0]!, t: 0, d2: Number.MAX_VALUE }
  for (const reach of reaches) {
    const { d2, t } = segDist2(x, y, reach.ax, reach.ay, reach.bx, reach.by)
    if (d2 < best.d2) best = { reach, t, d2 }
  }
  return best
}

// Issue #20's acceptance, over the river polygons the Magra and the Vara run in (OSM's relation
// 1328370 and the Vara's own): their water is that of the nearest of their waterways where they run
// in them (`insideOf` in water/rivers.ts, as `nearestOn` in tools/water-areas.ts carves them).
// Regression: read on the whole course of a ditch on the terrace beside the Magra's plain
// (1070845492), 259 m off outside the polygon, the Magra's polygon held its water at (−15744, −4608)
// at 8.6 m, 7.3 m over the Magra's and 2.6 m deep.
test("water: on the plain the Magra's and the Vara's polygons hold their waterways' water where they run in them, over the rivers' by more than 1 m only a tributary's that meets them", () => {
  const index = waterIndex(WHOLE.water, WHOLE.areas)
  const rivers = new Set(
    WHOLE.water.flatMap((w, i) => (w.name === "Fiume Magra" || w.name === "Fiume Vara" ? [i] : [])),
  )
  // The waters that meet them: ending on a vertex of theirs, or of a water that does.
  const at = new Map<string, Array<number>>()
  WHOLE.water.forEach((w, i) =>
    w.z.forEach((_, v) => {
      const key = `${w.pts[2 * v]},${w.pts[2 * v + 1]}`
      at.set(key, [...(at.get(key) ?? []), i])
    }),
  )
  const meet = new Set(rivers)
  for (let size = 0; size !== meet.size;) {
    size = meet.size
    WHOLE.water.forEach((w, i) => {
      const on = at.get(`${w.pts.at(-2)},${w.pts.at(-1)}`) ?? []
      if (on.some((j) => j !== i && meet.has(j))) meet.add(i)
    })
  }
  /** The level of the water of `reach` `t` along it at the mean flow, as `waterAt` reads it. */
  const levelOn = (r: (typeof index.pools)[number]["reaches"][number], t: number) =>
    Math.max(
      SEA_LEVEL,
      r.bedA +
        (r.bedB - r.bedA) * t +
        (r.stageA + (r.stageB - r.stageA) * t) * Ops.pow(MEAN, STAGE),
    )
  const faults: Array<string> = []
  let wet = 0,
    over = 0
  for (const pool of index.pools) {
    const own = pool.reaches.filter((r) => rivers.has(r.piece))
    // The plain's part of the polygon: round the rivers' reaches under PLAIN, as far as its width.
    const low = own.filter((r) => Math.min(r.bedA, r.bedB) < PLAIN)
    if (pool.level !== undefined || low.length === 0) continue
    const [x0, y0, x1, y1] = pool.box
    const c0 = Math.floor(x0 / STEP),
      r0 = Math.floor(y0 / STEP),
      cols = Math.ceil(x1 / STEP) - c0 + 1
    fillPolygon(
      pool.rings,
      -STEP / 2,
      -STEP / 2,
      STEP,
      { c0, r0, cols, rows: Math.ceil(y1 / STEP) - r0 + 1 },
      (k) => {
        const x = (c0 + (k % cols)) * STEP,
          y = (r0 + Math.floor(k / cols)) * STEP
        const river = nearestReach(own, x, y),
          base = levelOn(river.reach, river.t)
        if (base >= PLAIN) return
        const here = index.at(x, y, terrainZ(x, y), MEAN)
        if (here === undefined) return
        wet++
        const { reach: r } = nearestReach(pool.reaches, x, y),
          id = WHOLE.water[r.piece]!.id
        const mx = (r.ax + r.bx) / 2,
          my = (r.ay + r.by) / 2
        if (pool.rings.filter((ring) => inRing(mx, my, ring)).length % 2 === 0)
          faults.push(`(${x}, ${y}) holds ${id}'s water from outside its polygon`)
        if (here.level <= base + PERCH) return
        over++
        if (!meet.has(r.piece))
          faults.push(
            `(${x}, ${y}) holds ${id}'s water at ${here.level.toFixed(2)}, the rivers' ${base.toFixed(2)}, and it meets neither`,
          )
      },
    )
  }
  assert.deepEqual(faults, [])
  // 5,173 wet points, 8 of them over the rivers by more than 1 m, at most 2.24: the Calcandola's,
  // 375205186's and 238380857's water where they fall into the Magra's polygon (2026-11-21)
  assert.ok(wet > 5000, `${wet} wet points on the plain, ${over} over the rivers by more than 1 m`)
})

test("walls: water stops neither feet nor wheels; the shore walls ring it, and people and animals keep to them", () => {
  // The middle of every wide river's reach away from the roads and the map's edge: no walk or drive wall within 2 m, a shore wall
  // within its bed, or within 5 m past the nearest ground in no lake or river polygon, whose edge
  // the shore walls ring (the Aulella runs 17–51 m from its polygon's outline from x −8390 to its
  // mouth in the Magra).
  const { minX, minY, maxX, maxY } = MAP.bounds
  const areas = WHOLE.areas.filter((a) => isWaterArea(a.kind))
  const wet = (x: number, y: number) =>
    areas.some((a) => a.rings.filter((r) => inRing(x, y, r)).length % 2 === 1)
  /** How far the nearest ground in no water area lies from (x, y), to the metre, 64 ways round; Infinity past 400 m. */
  const dry = (x: number, y: number) => {
    for (let r = 0; r <= 400; r++)
      for (let t = 0; t < 64; t++)
        if (!wet(x + r * Ops.cos((t * Math.PI) / 32), y + r * Ops.sin((t * Math.PI) / 32))) return r
    return Number.POSITIVE_INFINITY
  }
  let checked = 0
  for (const w of WHOLE.water.filter((o) => o.w >= 12))
    for (let k = 0; k < w.pts.length / 2; k += 5) {
      const x = w.pts[2 * k]!,
        y = w.pts[2 * k + 1]!
      if (
        Math.min(x - minX, maxX - x, y - minY, maxY - y) < 30 ||
        outlineDistance(x, y) < 30 ||
        WHOLE.roads.some((r) =>
          r.pts.some((v, i) => i % 2 === 0 && Ops.hypot(v - x, r.pts[i + 1]! - y) < 30),
        )
      )
        continue
      checked++
      // A wall a body in the water meets (`meets`): one with no level, or one on the water's level.
      // A bridge's parapet stands at its deck's top and stops no swimmer under it: the A15's over the
      // Magra by Caprigliola, at 69.8 m, passes 0.005 m from a vertex of the river at 41.5 m.
      const near = (kind: "walk" | "land" | "drive", r: number) =>
        wallsNear(kind, x - r, y - r, x + r, y + r).some(
          (s) => segmentDistance(s, x, y) < r && meets(s, w.z[k]!),
        )
      assert.ok(!near("walk", 2) && !near("drive", 2), `a wall in the water at ${x}, ${y}`)
      assert.ok(
        near("land", w.bed + 5) || near("land", dry(x, y) + 5),
        `no shore wall by the water at ${x}, ${y}`,
      )
    }
  assert.ok(checked > 20, `${checked} river points checked`)
})
