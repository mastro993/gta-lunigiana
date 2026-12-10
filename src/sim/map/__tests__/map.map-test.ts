import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { builtTestMaps } from "../../../tools/__tests__/test-maps.ts"
import { LANDMARKS } from "../../../tools/districts.ts"
import { type Dem, loadDtm } from "../../../tools/dtm.ts"
import { centroid as ringCentre, pointInRing as inRing, ringBox } from "../../../tools/geometry.ts"
import { listedNodes } from "../../../tools/grid-tiles.ts"
import { clips, corridorHalf, CUT_SLACK } from "../../../tools/house-walls.ts"
import { type JoinedMap, readWholeMap, wholeMap } from "../../../tools/map-file.ts"
import { ROAD_PASSES } from "../../../tools/profiles.ts"
import { dtmDir, inRects, PARTS, regionFromArgs } from "../../../tools/region.ts"
import { STONE_CORES } from "../../../tools/stone-cores.ts"
import { sheet2k, SOURCES } from "../../../tools/survey-ids.ts"
import { PERCH } from "../../../tools/water.ts"
import { meets } from "../../body.ts"
import { moveCircles, segmentDistance, segT, staticGrid } from "../../collide.ts"
import { SEA_LEVEL } from "../../water/channel.ts"
import { roadLevel } from "../ground.ts"
import {
  BUILDING_STYLES,
  districtAt,
  graph,
  heightAt,
  inPlay,
  isAreaKind,
  isDrivable,
  isMotorRoad,
  MAP,
  outlineDistance,
  type Road,
  ROAD_CLASSES,
  type Segment,
  wallsNear,
} from "../index.ts"
import { UNDERPASS } from "../kinds.ts"
import { allNodes, edgeAt, nodeAt } from "./graph-at.ts"
import { overpassShortfalls } from "./overpass-checks.ts"

const { hypot } = Ops
/** The dense layers and the vectors live in the tiles: these checks read them all, joined in the whole map's order. */
const WHOLE = wholeMap()
const segsOf = (flat: ReadonlyArray<number>, closed = false): Array<Segment> => {
  const out: Array<Segment> = [],
    n = flat.length / 2
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n
    out.push({ ax: flat[2 * i]!, ay: flat[2 * i + 1]!, bx: flat[2 * j]!, by: flat[2 * j + 1]! })
  }
  return out
}
/** Points every `step` m along a flat polyline. */
const samples = (pts: ReadonlyArray<number>, step: number) =>
  segsOf(pts).flatMap((s) => {
    const len = hypot(s.bx - s.ax, s.by - s.ay),
      out: Array<{ x: number; y: number }> = []
    for (let d = 0; d < len; d += step)
      out.push({ x: s.ax + ((s.bx - s.ax) * d) / len, y: s.ay + ((s.by - s.ay) * d) / len })
    return out
  })
/** Crossing points of two flat polylines with the parameter along each segment. */
const crossings = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
  const out: Array<{ x: number; y: number; i: number; t: number; j: number; u: number }> = []
  segsOf(a).forEach((p, i) =>
    segsOf(b).forEach((q, j) => {
      const ex = p.bx - p.ax,
        ey = p.by - p.ay,
        fx = q.bx - q.ax,
        fy = q.by - q.ay,
        den = ex * fy - ey * fx
      if (den === 0) return
      const t = ((q.ax - p.ax) * fy - (q.ay - p.ay) * fx) / den,
        u = ((q.ax - p.ax) * ey - (q.ay - p.ay) * ex) / den
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1)
        out.push({ x: p.ax + ex * t, y: p.ay + ey * t, i, t, j, u })
    }),
  )
  return out
}
const zAt = (z: ReadonlyArray<number>, i: number, t: number) => z[i]! + (z[i + 1]! - z[i]!) * t
/**
 * Items gridded by the bounding box of their flat coordinates grown by `pad` m: `near` lists, in
 * input order, every item whose grown box may overlap the query box (a broad phase for the exact test).
 */
const bucketed = <T>(
  items: ReadonlyArray<T>,
  flat: (t: T) => ReadonlyArray<number>,
  pad: number,
) => {
  const boxes = items.map((t) => {
    const [x0, y0, x1, y1] = ringBox(flat(t))
    return [x0 - pad, y0 - pad, x1 + pad, y1 + pad] as const
  })
  const grid = staticGrid(items.length, (k) => boxes[k]!, 32)
  return (x0: number, y0: number, x1 = x0, y1 = y0): Array<T> => {
    const found: Array<number> = []
    grid(x0, y0, x1, y1, (k) => found.push(k))
    return found.sort((a, b) => a - b).map((k) => items[k]!)
  }
}
/**
 * No wall of `kind` within `r` of (x, y) that a body whose ground stands at `level()` meets, read
 * only for a wall with a level (a bridge's parapet stands on its deck's); every wall with no `level`.
 */
const clear = (
  kind: "walk" | "drive",
  x: number,
  y: number,
  r: number,
  level?: () => number | undefined,
) =>
  wallsNear(kind, x - r, y - r, x + r, y + r).every((s) => {
    if (segmentDistance(s, x, y) >= r) return true
    const z = s.level === undefined ? undefined : level?.()
    return z !== undefined && !meets(s, z)
  })
/** Strictly inside the built terrain's box, where the trees stand. */
const inside = (x: number, y: number) =>
  x > MAP.bounds.minX && x < MAP.bounds.maxX && y > MAP.bounds.minY && y < MAP.bounds.maxY
const STATION = { x: -493.8, y: 436.9 },
  ALTO = { x: -34.4, y: -300.3 }
/** OSM place nodes of the villages the map was widened for. */
const VILLAGES = {
  "Equi Terme": { x: 1804.9, y: 721 },
  Gragnola: { x: -1751.2, y: 3360.4 },
  Colognola: { x: -1732.9, y: 1119.4 },
  Campiglione: { x: -2255.9, y: 1473.2 },
  Viano: { x: -2319.6, y: 58.6 },
  Vinca: { x: 2273.6, y: -2620.3 },
  Ugliancaldo: { x: 4157.6, y: 1461.8 },
  Tenerano: { x: -2169.5, y: -986.6 },
  // Fivizzano's part (#17), each toLocal of its OSM place node to 0.1 m.
  Fivizzano: { x: -320.8, y: 8511.4 }, // 61753605, place=town
  "Casola in Lunigiana": { x: 3636.2, y: 4245.8 }, // 61753608
  Gassano: { x: -2931.1, y: 4708.6 }, // 1267021147
  Soliera: { x: -4821.2, y: 5160.6 }, // 1267021078
  Moncigoli: { x: -3288.1, y: 6589.5 }, // 1267021341
  Mommio: { x: 5044.1, y: 9835.6 }, // 1293345469
  Pugliano: { x: 5494.5, y: 5007.8 }, // 1293344699, Minucciano (LU)
  "Pieve San Lorenzo": { x: 5305.7, y: 3596 }, // 686999380, Minucciano (LU)
  Vigneta: { x: 4280.6, y: 5462.6 }, // 689297699
  Castiglioncello: { x: 4440, y: 5894.1 }, // 691864868
  Signano: { x: 1240.2, y: 9427.5 }, // 1293344812
  Turano: { x: 1712.1, y: 9444 }, // 1293345648
  Antognano: { x: 6014.3, y: 4363.9 }, // 1293344553, Minucciano (LU)
  "Pieve San Paolo": { x: 3450.9, y: 10553.7 }, // 1293344540
  Verrucola: { x: 639.8, y: 8993.7 }, // 1467639451: its disc holds the Fortezza della Verrucola
  // Fosdinovo's part (#18), each toLocal of its OSM place node to 0.1 m: the issue's ten, then
  // every other village and hamlet in its play area that the traffic graph reaches.
  Fosdinovo: { x: -8889.1, y: -3103.5 }, // 61753606: its disc holds the Castello Malaspina
  Caniparola: { x: -10575.6, y: -5990.5 }, // 6216431816
  Tendola: { x: -7377.9, y: -56.6 }, // 251991765
  Ponzanello: { x: -10377.7, y: 425.1 }, // 6550116039; the issue's (-10265, 634) is its castle's node 6910610606
  "San Terenzo Monti": { x: -6375.3, y: 1266.2 }, // 1267019877
  Ceserano: { x: -6021, y: 3373.4 }, // 251993868
  Bardine: { x: -9182.4, y: 2895.5 }, // 1267020593, Aulla's; Fivizzano's Bardine (1411140437) shares the name
  Marciaso: { x: -4174, y: -1608 }, // 1267021604
  Pulica: { x: -6751.4, y: -1728.8 }, // 1267019411
  Gignago: { x: -8601.1, y: -4305.5 }, // 616791768
  Colla: { x: -5009, y: 2602.5 }, // 1267019481
  Castelpoggio: { x: -4409.2, y: -5498.8 }, // 579493397, Carrara: the mask bends out for it
  "Bardine di San Terenzo": { x: -5296, y: 1661.9 }, // 1267021422
  "Cà della Vacca": { x: -9498.6, y: -5688.1 }, // 616625011, Castelnuovo Magra (SP)
  Canova: { x: -7973.1, y: 3393.1 }, // 1267021246
  Caprignano: { x: -8664.2, y: -5132.1 }, // 616625695, Castelnuovo Magra (SP)
  Caprognano: { x: -8823.7, y: -4697.4 }, // 616625842
  Cecina: { x: -3724.7, y: -877.6 }, // 1267019643
  Celso: { x: -11091, y: -3931.4 }, // 1411140343
  Colletto: { x: -11197.8, y: -3740.1 }, // 1411140753
  Corsano: { x: -3187.4, y: 2037.9 }, // 1267021377
  Gallogna: { x: -3872.7, y: 2042.5 }, // 1267020398
  Gignola: { x: -9081.3, y: -2180.8 }, // 1267019579
  Giucano: { x: -10521.5, y: -1991 }, // 1267020222
  Gorasco: { x: -8063.4, y: 2315.8 }, // 1267020909
  "La Vagina": { x: -9050.8, y: -1111.8 }, // 1267020986
  Maglietola: { x: -4281.3, y: 2070.8 }, // 1267020741
  "Monte Carboli": { x: -8260.1, y: -2302.8 }, // 1267020365
  Montecchio: { x: -9725.4, y: -6007.8 }, // 1411140963, Castelnuovo Magra (SP)
  Pomarino: { x: -10151.6, y: 2796.8 }, // 1267021765
  Porredo: { x: -10140.8, y: -5106.7 }, // 1411140877
  Posterla: { x: -4591.4, y: 306.7 }, // 1267020947
  Vallecchia: { x: -7893.4, y: -5782.9 }, // 1411140583, Castelnuovo Magra (SP)
  Vercalda: { x: -9593.6, y: -3728.2 }, // 1411140955
  "Villaggio Bertani": { x: -10530.7, y: -5256.7 }, // 1411140648
  // Aulla's part (#19), each toLocal of its OSM place node to 0.1 m: the issue's eleven, then
  // every other village and hamlet in its play area that the traffic graph reaches.
  Aulla: { x: -12975.1, y: 5866.7 }, // 61753613, place=town
  Podenzana: { x: -15038.9, y: 4944.4 }, // 61753583
  Terrarossa: { x: -13547.9, y: 7790.8 }, // 1445480229
  Barbarasco: { x: -14643.6, y: 8930.7 }, // 997723706
  Tresana: { x: -17366.6, y: 10277.9 }, // 61753580
  Lusuolo: { x: -14596.8, y: 11523 }, // 1003622010, Mulazzo
  "Licciana Nardi": { x: -7345.1, y: 11457.9 }, // 61753612
  Monti: { x: -10064.8, y: 9511.3 }, // 1003630416; the issue's (-10065, 9905), 393.7 m north, is its castle
  Pontebosio: { x: -8633, y: 9794.5 }, // 1003630492, 56.8 m from the issue's (-8605, 9844)
  Bastia: { x: -6524, y: 11411.3 }, // 1003630470, 21.7 m from the issue's (-6523, 11433)
  Serricciolo: { x: -7985.2, y: 4661.6 }, // 1267020533
  Amola: { x: -10679.7, y: 10645.5 }, // 996977166
  Bagni: { x: -13440.6, y: 4846 }, // 1267021666
  "Baltrina II": { x: -15398.6, y: 8489.9 }, // 1445480415
  Barisello: { x: -8753, y: 5327.6 }, // 1267019770
  Bigliolo: { x: -6391, y: 7871.3 }, // 1467639422
  Bocceda: { x: -18515.1, y: 6362.2 }, // 1445480930
  Bola: { x: -18690.7, y: 8182.9 }, // 1445480034
  Bondola: { x: -7300.9, y: 8973.3 }, // 1467639423
  Bottria: { x: -16633.3, y: 9386.7 }, // 1003630397
  Cadodolo: { x: -6323.5, y: 7393.3 }, // 1467639424
  Calcinara: { x: -13478.4, y: 5282.5 }, // 1267019804
  "Campo di Sopra": { x: -16866.4, y: 6646.7 }, // 1445480862
  Campogrande: { x: -6156.6, y: 12649 }, // 10710037009
  Campoli: { x: -15748.9, y: 12578 }, // 1003621998, Mulazzo
  Camporella: { x: -20035.5, y: 9943.1 }, // 1497141699
  Canala: { x: -15250.4, y: 7513.5 }, // 1445480319
  Careggia: { x: -17527.1, y: 9586.7 }, // 1003630444
  "Castello di Villa": { x: -18576.1, y: 10091.4 }, // 1497141703
  Catizzola: { x: -15401.1, y: 11480.5 }, // 1003621970
  Cercò: { x: -16159.9, y: 7013.9 }, // 1445480306
  Ceresedo: { x: -15071.8, y: 5197.1 }, // 1267020301
  Cerghiraro: { x: -16014.9, y: 5400.2 }, // 1267021028
  Collecchia: { x: -6713.8, y: 5414.5 }, // 1267020120, Fivizzano's; Monzone's hand-placed Collecchia (districts.ts) shares the name
  Corneda: { x: -16012.6, y: 9414.2 }, // 1003630367, Tresana's; Villafranca's Corneda (7856861160) shares the name
  Cortenovo: { x: -11314.8, y: 11312.6 }, // 1003630399, Villafranca in Lunigiana
  "Croce-Pianello": { x: -20230.1, y: 5361 }, // 1445480660
  "Cuccarello I": { x: -6879.2, y: 10120.9 }, // 1003630377
  "Cuccarello II": { x: -6376.9, y: 10000.4 }, // 1003630393
  Fertigliana: { x: -5831.7, y: 9382.7 }, // 1005310962
  Fogana: { x: -20507.9, y: 4976.3 }, // 1445480780
  Fornoli: { x: -12918.9, y: 10330.5 }, // 1003630409, Villafranca in Lunigiana
  Gabanasco: { x: -8245.3, y: 10256.4 }, // 10650288272
  Genicciola: { x: -20298.4, y: 6248.7 }, // 1445480894
  Giovagallo: { x: -19670.5, y: 8177 }, // 1445480407
  Groppo: { x: -17877.9, y: 8550.2 }, // 1445480636
  "I Saldi": { x: -10932.4, y: 11089.9 }, // 1003630487, Villafranca in Lunigiana
  "La Costa": { x: -15809.1, y: 4775.1 }, // 1267020282
  "La Piastra": { x: -13541.4, y: 9334.3 }, // 1003630381, Villafranca in Lunigiana
  Loppiedo: { x: -16519.1, y: 5069.1 }, // 1267019445
  Lorenzana: { x: -16606.9, y: 11537.2 }, // 1003622009
  Magliola: { x: -8013.6, y: 10607.7 }, // 10650288210
  Malacosta: { x: -10594.7, y: 6943.3 }, // 1467639436
  Masero: { x: -12849.9, y: 7225.1 }, // 1445480925
  Meredo: { x: -17578, y: 6181 }, // 1445480921
  Merizzo: { x: -11130.6, y: 12407.8 }, // 996611375, Villafranca in Lunigiana
  Metti: { x: -16099.2, y: 5084 }, // 1267019905
  Montale: { x: -14870.1, y: 4944 }, // 1267019719
  "Montedivalli-Chiesa": { x: -20713.4, y: 4477.3 }, // 1445480844
  Montevalese: { x: -7454.8, y: 4680.6 }, // 1267021125, Fivizzano
  "Monti di Licciana": { x: -9326.9, y: 9896.1 }, // 996979783
  Nave: { x: -14458, y: 7930.4 }, // 1445480288
  Novegigola: { x: -18185.7, y: 6736.9 }, // 1445480512
  Olivola: { x: -7977.6, y: 7185.8 }, // 1467639438
  Ortigaro: { x: -20402.1, y: 9665.4 }, // 1497141706
  Pallerone: { x: -10149.7, y: 4806.2 }, // 1267019546
  Panicale: { x: -8078.8, y: 11782.5 }, // 996972383
  Paretola: { x: -5415.4, y: 11109 }, // 1005310963
  Pera: { x: -20340.9, y: 10081.9 }, // 1497141707
  Piano: { x: -7495, y: 11201.9 }, // 10661199892
  "Piano di Collecchia": { x: -7116.3, y: 5876.3 }, // 1267020199, Fivizzano
  Pietrasalta: { x: -19941.9, y: 8154 }, // 1445479942
  Ponte: { x: -14260.7, y: 8222.2 }, // 1445480161
  Popetto: { x: -17518.4, y: 11930.5 }, // 1003621982
  Prato: { x: -19819.8, y: 4976.4 }, // 1445480903
  Quercia: { x: -9861.3, y: 7765 }, // 1467639443
  "Rometta Apuana": { x: -6515.2, y: 4323.2 }, // 5018892695, Fivizzano
  Saldina: { x: -7432.2, y: 6487.5 }, // 1267020726
  Saletto: { x: -13767.6, y: 5130.8 }, // 1267021574
  Sanacco: { x: -10190.6, y: 7500.6 }, // 1467639444
  Serrapiana: { x: -18137.5, y: 9481.4 }, // 1003630392
  "Stazione di Rometta": { x: -5625.7, y: 4476.1 }, // 1267020838, Fivizzano
  Tassonarla: { x: -15318.1, y: 8034.7 }, // 1445480687
  Tavella: { x: -19574.1, y: 7594.3 }, // 1445480795
  Trinala: { x: -8294.4, y: 10597.4 }, // 1003630407
  Vaccareccia: { x: -8973.7, y: 8609.6 }, // 1467639448
  Vaggi: { x: -20724.4, y: 5012.6 }, // 1445480749
  Valenza: { x: -8947.2, y: 7046.6 }, // 1467639449
  Valle: { x: -19629.2, y: 10897.6 }, // 10289140813
  Verpiana: { x: -8450.3, y: 5432.9 }, // 1267019981
  "Villa Rosticciola": { x: -19020.1, y: 10396.8 }, // 10289122205
  Villanova: { x: -6569.4, y: 6722.5 }, // 1467639452
  Villecchia: { x: -19817.1, y: 11258.3 }, // 1003621973
  // Sarzana's part (#20), each toLocal of its OSM place node to 0.1 m: the issue's ten, then
  // every other village and hamlet in its play area that the traffic graph reaches.
  Sarzana: { x: -13599.4, y: -5397.3 }, // 66586997, place=town
  "Santo Stefano di Magra": { x: -17011, y: 372.2 }, // 1531400346, place=town
  "Ponzano Magra": { x: -16389.8, y: -1548 }, // 66587022
  Falcinello: { x: -13475.4, y: -1037.5 }, // 1229330058
  "Vezzano Inferiore": { x: -19183.5, y: -2142.3 }, // 66587035
  "Vezzano Superiore": { x: -19873.5, y: -2239.3 }, // 8631872417
  Arcola: { x: -17919.9, y: -5263.3 }, // 1214195899, place=town
  "Romito Magra": { x: -15692.4, y: -6974.4 }, // 316529666
  Caprigliola: { x: -15772.8, y: 1466.5 }, // 866311548; the issue's (-15931, 1517), 166.1 m west-north-west, is its walls' node 8458093784
  Ceparana: { x: -19497.3, y: 549.8 }, // 3311624642
  Baccano: { x: -18669.3, y: -5488.8 }, // 1214196038
  Bastremoli: { x: -22886.5, y: -641.9 }, // 316052356, Follo
  Battifollo: { x: -14840.4, y: -6732.9 }, // 316529665
  Bettola: { x: -16054.7, y: 1693.5 }, // 1267020425
  Bibola: { x: -11897.9, y: 3383.3 }, // 1267021215
  Bolano: { x: -18747.9, y: 2877.8 }, // 66586953
  Boschetto: { x: -21202.3, y: 2228.1 }, // 1445480746
  Bottagna: { x: -20101.2, y: -854.8 }, // 7395969782
  Buonviaggio: { x: -21677, y: -1925.6 }, // 8566712344
  Carignano: { x: -11606, y: -1538.8 }, // 1088681747
  Carozzo: { x: -21704.2, y: -3322.7 }, // 1701180014, La Spezia: the mask bends out for it
  "Casa Scattina": { x: -20199.9, y: 3055.5 }, // 1445480537
  "Casesa -Pantano": { x: -13319.5, y: 73.5 }, // 12610476327, OSM's name as tagged
  Castello: { x: -22177.9, y: 2585.3 }, // 6822457806, Follo; Follo's hamlet Castello (1389734280) lies outside the play area
  Cerri: { x: -16957.8, y: -7318.8 }, // 1193262139
  Chiamici: { x: -15362.9, y: 2000.7 }, // 6715770051
  "Costa di Tivegna": { x: -21992.8, y: 1967.1 }, // 1445480956, Follo
  Fornola: { x: -18394.7, y: -2929.8 }, // 8631872419
  Fresonara: { x: -19270.2, y: -4340 }, // 4706304353
  Guercio: { x: -16914.3, y: -7696.2 }, // 1724195028
  "Guercio Carpione": { x: -16636.7, y: -7421.5 }, // 1724195023, Lerici
  Isola: { x: -16366, y: 2530.8 }, // 1267019612
  "La Serra": { x: -21935.9, y: 1053.6 }, // 6822457790, Follo
  "Lago Scuro": { x: -19983.7, y: 835.2 }, // 1445480028
  Masignano: { x: -18015, y: -4255 }, // 6814284197
  "Montebello di Cima": { x: -19596.3, y: 4122.4 }, // 1445480005, Bolano's land in Aulla's rectangle, played since this part plays Bolano whole
  "Montebello di Mezzo": { x: -20047, y: 3762.2 }, // 1445480724
  "Monti di Arcola": { x: -18983.5, y: -4673.8 }, // 4706304354
  Paghezzana: { x: -11660.5, y: -3875.5 }, // 1411140308
  Pagliadiccio: { x: -21290.8, y: 3262.9 }, // 1445480953
  Panigale: { x: -19246, y: 2947.5 }, // 1445480131
  "Piana Battolla": { x: -22216.3, y: 3562.4 }, // 290590223, Follo
  "Piano di Arcola": { x: -17344.9, y: -4031.8 }, // 8631872420
  "Piano di Follo": { x: -21206, y: -147.8 }, // 316052360, Follo
  "Piano di Valeriano": { x: -20655.8, y: -295.1 }, // 4416938602
  "Piano di Vezzano 1": { x: -18373.6, y: -1274.4 }, // 11280401080
  "Piano di Vezzano 2": { x: -16190, y: -3319.2 }, // 1267020874
  Pietralba: { x: -18748.2, y: -6484 }, // 8631872421
  "Ponte di Arcola": { x: -17421.1, y: -5056 }, // 66586870
  "Ponzano Superiore": { x: -14787.1, y: -560.8 }, // 601383602
  "Prati di Vezzano": { x: -18998, y: -3866.6 }, // 6814284196
  Ressora: { x: -16885.3, y: -5757.1 }, // 1724200899
  Senato: { x: -14029.9, y: -8378.8 }, // 316529667, Lerici
  Serralta: { x: -20704, y: 3379 }, // 1445480702
  Stadano: { x: -16349.5, y: 3078.1 }, // 1267019518
  Tirolo: { x: -17769.6, y: 2181 }, // 1445480436
  Trebiano: { x: -16534.3, y: -6562.7 }, // 1193262135
  Villa: { x: -19057.5, y: 1930.1 }, // 1445480571
  // Bagnone's part (#22), each toLocal of its OSM place node to 0.1 m: the issue's nine, then every
  // other village and hamlet in its play area that the traffic graph reaches. Where a name is
  // another part's already, the key says so and `district` gives the disc's name.
  Bagnone: { x: -10825.9, y: 16999.5 }, // 61753579, 0.5 m from the issue's (-10826, 16999)
  "Castiglione del Terziere": { x: -11065.3, y: 14737.7 }, // 1003630458, 46.1 m from the issue's (-11081, 14781)
  Malgrate: { x: -12712.4, y: 16922.4 }, // 1003630483, 5.8 m from the issue's (-12714, 16928)
  Virgoletta: { x: -12697.1, y: 15051 }, // 767528216, 176.8 m from the issue's (-12538, 15128)
  Treschietto: { x: -9428.3, y: 19631.7 }, // 1003626833, 371.3 m from the issue's (-9796, 19580)
  Vico: { x: -10161.5, y: 19718.1 }, // 305797946, 0.5 m from the issue's (-10162, 19718)
  Corlaga: { x: -10750.6, y: 18877.5 }, // 1003626835, 0.6 m from the issue's (-10751, 18877)
  Gabbiana: { x: -9299.4, y: 14020.2 }, // 996610603, 0.4 m from the issue's (-9299, 14020)
  Lusana: { x: -8517.4, y: 14254.2 }, // 996611308, 0.4 m from the issue's (-8517, 14254)
  Agnetta: { x: -11321.9, y: 18715.9 }, // 1003626841
  Apella: { x: -5091, y: 17367.5 }, // 575098696
  Baratti: { x: -9422.5, y: 13674.5 }, // 996611389
  Canale: { x: -11825.2, y: 18767.9 }, // 3824025761
  Canaletto: { x: -12468.5, y: 16582.3 }, // 1003630420
  Canneto: { x: -10082.4, y: 20028.3 }, // 1003626855
  Cassolana: { x: -9438.1, y: 13227.8 }, // 996611241
  "Castello (Bagnone)": { x: -9687.6, y: 19614.8, district: "Castello" }, // 6780646610
  Collesino: { x: -6877.8, y: 17345.7 }, // 1003630489
  Compione: { x: -6663.1, y: 18727.7 }, // 1080443964
  Corvarola: { x: -10527.6, y: 14083.4 }, // 996611101
  Greciola: { x: -9485.4, y: 14395.1 }, // 996611327
  "Groppo (Bagnone)": { x: -10299.3, y: 15671.7, district: "Groppo" }, // 996610816
  Iera: { x: -7734.7, y: 18980.6 }, // 1080442412
  "Il Piano": { x: -12952.7, y: 14399.2 }, // 1003630453
  "La Montata": { x: -12991.7, y: 16807.1 }, // 1003630362
  Leugio: { x: -11058.9, y: 18125.2 }, // 1003630449
  "Località Ca' Giampietri": { x: -10398.6, y: 20440 }, // 5992632402
  "Maestà dei Saldi": { x: -4825.6, y: 13529.5 }, // 1005310967
  "Mochignano di Sopra": { x: -9953, y: 18276.6 }, // 1003630354
  "Mochignano di Sotto": { x: -10120.4, y: 17852 }, // 1003630378
  "Montale (Bagnone)": { x: -10335.3, y: 20544.9, district: "Montale" }, // 5986566730
  Monterole: { x: -9850.5, y: 20408.6 }, // 1003626850
  Nezzana: { x: -11446.5, y: 17093.8 }, // 1003630437
  Orturano: { x: -11689.9, y: 17736.9 }, // 1003630457
  Palestro: { x: -9121, y: 19580.4 }, // 6780646611
  Pastina: { x: -9774.9, y: 17050.5 }, // 1003630425
  Pieve: { x: -9617, y: 15419 }, // 1003630476
  Querceta: { x: -9478.3, y: 19767.2 }, // 6779954516
  Stazzone: { x: -10759.1, y: 19344.8 }, // 1003626845
  "Valle (Bagnone)": { x: -9106.6, y: 19417.5, district: "Valle" }, // 6780646613
  Vespeno: { x: -10280.6, y: 14905.9 }, // 1003630428
  "Via della Stazione": { x: -11933.2, y: 16540.4 }, // 1003630363
  "Vico Valle": { x: -10459.1, y: 20551.5 }, // 1003626846
  "Villa di Panicale": { x: -8100.1, y: 13027.2 }, // 996977792
  // Comano's part (#23), each toLocal of its OSM place node to 0.1 m: the issue's nine, then every
  // other village and hamlet in its play area that the traffic graph reaches, with a kerbside spot.
  // Where a name is another part's already, the key says so and `district` gives the disc's name.
  // Left out: Crocetta (4868480428) stands 144 m from the nearest traffic (Via Provinciale; a track
  // passes at 18 m) and holds no spot, Capugnano (6564800485) 112 m (paths pass at 8 m; Via Prota),
  // Cattognana (10710061333) 122 m and no spot, and Cassettana (10710043253) is reached (17 m) by a
  // service road, which holds no kerbside spot (`docs/map.md`, Known data limitations).
  Comano: { x: 42.1, y: 14591.6 }, // 61753609, 0.4 m from the issue's (42, 14592)
  Crespiano: { x: -2543.8, y: 14088.2 }, // 2598570842, 0.3 m from the issue's (-2544, 14088)
  Camporaghena: { x: 3208.8, y: 15668.8 }, // 708696715, 0.3 m from the issue's (3209, 15669)
  Torsana: { x: 2602, y: 16734.6 }, // 708696690, 0.4 m from the issue's (2602, 16735)
  Bottignana: { x: 2949.1, y: 13225.2 }, // 3445093163, 0.2 m from the issue's (2949, 13225)
  Sassalbo: { x: 5360.7, y: 14065.9 }, // 1471987743, 0.3 m from the issue's (5361, 14066)
  Tavernelle: { x: -4399.2, y: 15646.6 }, // 575008084, 0.4 m from the issue's (-4399, 15647)
  Taponecco: { x: -4396.3, y: 16802.6 }, // 575098705, 0.5 m from the issue's (-4396, 16803)
  Varano: { x: -4323.9, y: 13952.8 }, // 4453902687, 0.2 m from the issue's (-4324, 13953)
  Lagastrello: { x: 288.2, y: 19943.1 }, // 316053195
  "Castello di Camporaghena": { x: 2948.1, y: 15896.2 }, // 1932388294
  "Bottignana di Sopra": { x: 2611.4, y: 13462.2 }, // 2598570807
  Immocomano: { x: -150.2, y: 14185.7 }, // 2598570830
  Prota: { x: -2542.1, y: 14587.1 }, // 2598570835
  "Castello (Comano)": { x: 791.6, y: 15179.4, district: "Castello" }, // 2598570856
  Canola: { x: -531.7, y: 14696.3 }, // 2598570867
  Scanderaruola: { x: 1884.4, y: 14735 }, // 3445093130
  "Casa Giannino": { x: 5448, y: 13373 }, // 4868402677
  Croce: { x: 393.5, y: 15055.1 }, // 10694794620
  "Montale (Comano)": { x: -4071.2, y: 14837.8, district: "Montale" }, // 10710037026
  Felegara: { x: -96.7, y: 14530.9 }, // 11059989052
  "Groppo San Pietro": { x: -1467.6, y: 15200.7 }, // 12556595970
  // Pontremoli's part (#24), each toLocal of its OSM place node to 0.1 m: the issue's ten but
  // Castevoli, then every other village and hamlet in its play area that the traffic graph reaches.
  // Left out: Castevoli, a known limit (its node 6534473242 names the frazione, in woods about 300 m
  // from any house, between its hamlets Borgo and Pieve, whose discs take its houses: the one spot
  // within 400 m of it falls to Foce's rim), Il Posticcio and Terceretoli (no spot within 350 m), La Costa and Montale (their spots fall to Canossa's rim),
  // Percangiola (to Sogaglia's and Pieve's), and nine that traffic reaches no nearer than 80 m (OSM's
  // tracks and paths only): Ara del Cerro (1.5 km), Campodone (509 m), Il Cargedo (404 m), Cologna
  // (277 m), Canciola (270 m), Gigliola (198 m), Rottigliana di Sotto (180 m), Ca' del Prato (149
  // m) and Serla (104 m), all but Ara del Cerro, Rottigliana and Serla without a spot too. Where a
  // name is another part's already, the key says so and `district` gives the disc's name. Campoli
  // and Popetto, Aulla's, stand in the overlap at y 11900...13000.
  Pontremoli: { x: -19757.7, y: 23937.7 }, // 61753599
  "Villafranca in Lunigiana": { x: -14425.4, y: 14769.5 }, // 61753595
  Filattiera: { x: -15611, y: 18783.9 }, // 61753610
  Mulazzo: { x: -19227, y: 17131.3 }, // 61753597
  Groppoli: { x: -16322.6, y: 15966.9 }, // 6516798611
  Montereggio: { x: -22934.8, y: 14818.1 }, // 613738004
  Arzelato: { x: -22537.1, y: 19948.6 }, // 601254516
  Caprio: { x: -15413, y: 21846.6 }, // 897948547
  Filetto: { x: -13541.1, y: 15502.7 }, // 886967248
  Ara: { x: -16942.5, y: 13471.5 }, // 7568650749
  "Arionzo-Cravilla": { x: -17299.5, y: 16799.7 }, // 1003622014
  Arnuzzolo: { x: -16802.5, y: 23698.5 }, // 897932786
  "Arpiola-Pianfurcano": { x: -17856.6, y: 17772.3 }, // 1003621999
  Arzengio: { x: -18185.9, y: 25313 }, // 602047945
  Bassone: { x: -22807.7, y: 24979.2 }, // 3461571610
  Belvedere: { x: -22828.9, y: 25259.9 }, // 1003601998
  Bergondola: { x: -15910, y: 14607.4 }, // 7856861119
  Borgo: { x: -17765.6, y: 14331.1 }, // 1003621996
  Busatica: { x: -19587.8, y: 18693.7 }, // 601254520
  "Ca' Grande": { x: -16469.9, y: 16927.1 }, // 7857104886
  "Ca' Rapetti": { x: -14450.8, y: 13685.4 }, // 1003621983
  Calizzana: { x: -17928.6, y: 23912.8 }, // 1003555139
  Canà: { x: -21968.4, y: 25572.1 }, // 1003601991
  "Canale (Pontremoli)": { x: -16836.3, y: 20992.7, district: "Canale" }, // 1003551377
  "Canale Scuro": { x: -19062.1, y: 22110.1 }, // 1003551320
  Canossa: { x: -16211.8, y: 13428.9 }, // 1003621992
  "Cantiere-Ponticello": { x: -17209.2, y: 20339.6 }, // 1003551324
  Careola: { x: -21029.8, y: 19962.4 }, // 601254515
  "Casa di Loia": { x: -22159.9, y: 13916 }, // 1003621990
  "Casa Rossa": { x: -15910.9, y: 16121.6 }, // 7857084766
  Caschiola: { x: -22472.1, y: 17004.6 }, // 1272574793
  "Case Corvi": { x: -21336.3, y: 24841.7 }, // 577505140
  Cassana: { x: -19547, y: 18349.5 }, // 601254519
  Castagnetoli: { x: -20237.1, y: 19418.6 }, // 577504991
  Cavallana: { x: -14592.7, y: 21711 }, // 1003551365
  "Cavezzana Gordana": { x: -22137, y: 22590.8 }, // 3461562564
  Ceretoli: { x: -17660.1, y: 25076 }, // 1003626858
  Codolo: { x: -23974.1, y: 23241.1 }, // 687046515
  Costa: { x: -22661, y: 24778.9 }, // 3461571609
  "Costa d'Arzola": { x: -16386.6, y: 14996 }, // 1003621976
  Crocetta: { x: -21475.9, y: 17596.2 }, // 1003621971
  Dozzano: { x: -21729.1, y: 23149.7 }, // 2418973834
  Foce: { x: -18253.9, y: 13387.8 }, // 1003621975
  Fontanasacqui: { x: -17259.6, y: 14460.1 }, // 7568650751
  Gavedo: { x: -17876.1, y: 15751.3 }, // 1003621993
  Gigliana: { x: -13721.5, y: 21142.6 }, // 897948532
  "Il Piano (Pontremoli)": { x: -16405.7, y: 15842.6, district: "Il Piano" }, // 7857084763
  "Irola di Sotto": { x: -13614.3, y: 19867 }, // 1003551368
  "La Cantina": { x: -16009.6, y: 15264.7 }, // 7857084759
  "La Vigna": { x: -13911.6, y: 14128.8 }, // 1003622007
  Macerie: { x: -16659.9, y: 23024.6 }, // 897950720
  Migliarina: { x: -17240.1, y: 19615.7 }, // 1003551314
  Mignegno: { x: -19725.5, y: 25477.4 }, // 1003602003
  Mocrone: { x: -13636.9, y: 17035.9 }, // 1003630395
  "Monti (Pontremoli)": { x: -16502.7, y: 23911.5, district: "Monti" }, // 1003555148
  "Morana di Sotto": { x: -22197.5, y: 25753.5 }, // 9215928798
  Novoleto: { x: -18574.8, y: 20745.3 }, // 1003555150
  Oppilo: { x: -20150.2, y: 20570.3 }, // 601254514
  Pala: { x: -18042.7, y: 21407.7 }, // 1003551354
  Parana: { x: -21529.8, y: 13373.2 }, // 1003622004
  "Pietra Piccata": { x: -23309.6, y: 19636.4 }, // 1003622017
  "Pieve (Pontremoli)": { x: -17998.2, y: 13066.2, district: "Pieve" }, // 1003630447
  "Pieve di Saliceto": { x: -18999.8, y: 21848.1 }, // 3461610881
  "Poggio d'Arzola": { x: -16643.5, y: 14806.1 }, // 7857084760
  "Ponte Magra": { x: -15078.3, y: 14491.4 }, // 1003622016
  "Ponte Teglia": { x: -18314.8, y: 19478 }, // 1003551357
  Ponticello: { x: -16488.1, y: 20705.2 }, // 2402394787
  Pozzo: { x: -20047.9, y: 17677.3 }, // 1003621989
  Pradaccio: { x: -14360.3, y: 16846.9 }, // 1003621995
  Pradola: { x: -16891.2, y: 13563.9 }, // 7568650748
  Rivazzo: { x: -16935.1, y: 13711.8 }, // 1003621985
  "Rocca Sigillina": { x: -13991, y: 22708.7 }, // 897945243
  "Saliceto Belvedere": { x: -18659.9, y: 21481.5 }, // 1003551297
  "Santa Giustina": { x: -18482.7, y: 22032.7 }, // 1003551339
  "Santissima Annunziata": { x: -19380.9, y: 22526.1 }, // 2402399013
  Scorano: { x: -21972.4, y: 24262.9 }, // 2419092541
  "Scorano Alto": { x: -22354.3, y: 23971.4 }, // 2419092540
  "Scorcetoli-Monteluscio": { x: -17444.7, y: 21147 }, // 1003551342
  Selva: { x: -13722.3, y: 15912.3 }, // 1003621987
  Sergola: { x: -22861.6, y: 24878.1 }, // 583336393
  Serravalle: { x: -15439.6, y: 22878 }, // 897945236
  Sogaglia: { x: -17780.5, y: 12986.7 }, // 7568650750
  Soglio: { x: -23820.3, y: 19659.1 }, // 1003621980
  Stallone: { x: -16065.2, y: 15635.7 }, // 7857084762
  "Stallone-Talavorno": { x: -16381.7, y: 16535 }, // 1003621979
  Talavorno: { x: -16922.4, y: 16991.2 }, // 7857104898
  Tarasco: { x: -16543.2, y: 24514 }, // 897932776
  Teglia: { x: -19097.2, y: 19715.8 }, // 601254521
  Torrano: { x: -22561.5, y: 21560.4 }, // 601254517
  Torretta: { x: -15757.7, y: 15711.5 }, // 7857084764
  Traverde: { x: -20433, y: 25782.6 }, // 1003601993
  "Val di Stola": { x: -17258.9, y: 15177 }, // 7857104903
  "Valle (Pontremoli)": { x: -22664.1, y: 21808.7, district: "Valle" }, // 601254518
  Vignola: { x: -21865.1, y: 25184 }, // 3461533780
  "Villa Ghelfi": { x: -18409, y: 19272.4 }, // 1003551376
  // The coast's part (#21), each toLocal of its OSM place node to 0.1 m: the issue's eleven, then
  // every other village and hamlet in its play area that the traffic graph reaches, with a kerbside
  // spot. Where a name is another part's already, the key says so and `district` gives the disc's
  // name. Left out: Tenuta di Marinella (1200249176) stands 233 m from the nearest traffic, as
  // Comano's Crocetta.
  "Bocca di Magra": { x: -11618.6, y: -12789.6 }, // 316529316, 0.6 m from the issue's (-11619, -12790)
  Fiumaretta: { x: -11414.1, y: -12116.9 }, // 316529318, 0.2 m from the issue's (-11414, -12117)
  Montemarcello: { x: -13148, y: -12844 }, // 587937071, the issue's point; its disc holds the Torre di Montemarcello
  Ameglia: { x: -13805.2, y: -10647.2 }, // 66586858, 0.3 m from the issue's (-13805, -10647)
  "Marinella di Sarzana": { x: -9070.7, y: -12605.9 }, // 316529319, 0.3 m from the issue's (-9071, -12606)
  "Luni Mare": { x: -10022.2, y: -11356.7 }, // 1262631177, 0.3 m from the issue's (-10022, -11357)
  "Castelnuovo Magra": { x: -9014.4, y: -6922.7 }, // 66586966, place=town, 0.5 m from the issue's (-9014, -6923); its disc holds the Castello dei Vescovi di Luni
  Molicciara: { x: -9493.7, y: -8367 }, // 7175597317, 0.3 m from the issue's (-9494, -8367)
  Ortonovo: { x: -6080.5, y: -8073.3 }, // 66587033, 0.5 m from the issue's (-6081, -8073)
  Nicola: { x: -7227.9, y: -9278.5 }, // 1411140671, 0.5 m from the issue's (-7228, -9278)
  "Isola (Luni)": { x: -7170, y: -9882.9, district: "Isola" }, // 4120580282, 0.1 m from the issue's (-7170, -9883); Sarzana's part's Isola (1267019612) shares the name
  "La Ferrara": { x: -12666.4, y: -11871 }, // 3114453912
  Zanego: { x: -14765.2, y: -11669.5 }, // 1073104419
  "Montemarcello Belvedere": { x: -13264.7, y: -11475.1 }, // 10104504658
  Cafaggio: { x: -13316.3, y: -10184.8 }, // 8631872428, the village; OSM's hamlet of the name (1821445153) stands 148 m off
  "Cafaggio (hamlet)": { x: -13187.8, y: -10257.5, district: "Cafaggio" }, // 1821445153
  Battilana: { x: -7584.9, y: -11350.2 }, // 4878496022, place=quarter
  Portonetti: { x: -8094, y: -10868 }, // 4416938603
  Fossone: { x: -6515.7, y: -10584.1 }, // 5220179864, place=suburb
  Dogana: { x: -7913.5, y: -10113 }, // 1411140567
  Provasco: { x: -9355.4, y: -10012 }, // 1411140256
  Fontia: { x: -5145.3, y: -9571.5 }, // 1411140603
  Palvotrisia: { x: -9169.2, y: -8670.1 }, // 7175597318
  Casano: { x: -7409.5, y: -8666.3 }, // 4120580281
  Luni: { x: -7002.1, y: -8526.5 }, // 4416938601, place=town: the comune's seat, not the Roman city
  "Molino del Piano": { x: -8981.2, y: -7842.8 }, // 7175597319
  "Colombiera-Molicciara": { x: -9704.5, y: -7908.8 }, // 1411140727
  "San Lazzaro": { x: -10967.1, y: -7713.9 }, // 2864454615
  "L'Annunziata": { x: -6416.1, y: -7453.3 }, // 579493399
  Cerreta: { x: -9538.7, y: -7009.5 }, // 1411140904
  "Borghetto-Melara": { x: -11022.7, y: -6794.4 }, // 1411140981
  Sarzanello: { x: -11308.2, y: -6329.9 }, // 7652552974, place=neighbourhood
  Crociata: { x: -13383.4, y: -6211.1 }, // 7652552972, place=neighbourhood
  // The Cisa's part (#25), each toLocal of its OSM place node to 0.1 m: the issue's nine (its
  // Montelungo and Guinadi are OSM's Montelungo Terme and Guinadi San Rocco), then every other
  // village and hamlet in its play area that the traffic graph reaches, with a kerbside spot. Where a
  // name is another part's already, the key says so and `district` gives the disc's name.
  // Left out: Arbioli (9215890796), Lagoscuro (7984390851), Ceresola (9215890805), Ravunello
  // (577582646) and Succisa (3461593088), which traffic reaches no nearer than 1,749, 420, 446, 1,117
  // and 295 m (OSM's tracks and paths only, the nearest track 35, 36, 10, 15 and 10 m off), and La
  // Piagna (5558590498), 21 m from the Toplecca road but holding no kerbside spot (the nearest, 386 m
  // off, falls to Toplecca di Sopra's rim: `docs/map.md`, Known data limitations).
  "Montelungo Terme": { x: -17750.4, y: 31703 }, // 992037984, 0.4 m from the issue's Montelungo (-17750, 31703)
  "Gravagna San Rocco": { x: -15502.2, y: 32298 }, // 992050013, 0.2 m from the issue's (-15502, 32298)
  "Cavezzana d'Antena": { x: -16363.4, y: 30511.9 }, // 577576490, 0.4 m from the issue's (-16363, 30512)
  Groppodalosio: { x: -14975.9, y: 29029 }, // 767202660, 0.1 m from the issue's (-14976, 29029)
  Previdè: { x: -15934.6, y: 29010 }, // 767202659, 0.4 m from the issue's (-15935, 29010)
  "Guinadi San Rocco": { x: -23519, y: 29738.6 }, // 577508497, 0.4 m from the issue's Guinadi (-23519, 29739)
  Grondola: { x: -22128.5, y: 28585.8 }, // 570688058, 0.5 m from the issue's (-22128, 28586)
  Cervara: { x: -24910.2, y: 28575.6 }, // 602060102, 0.4 m from the issue's (-24910, 28576)
  Bratto: { x: -22537.8, y: 32436.4 }, // 1003601987, 0.4 m from the issue's (-22538, 32436)
  Barca: { x: -23713.1, y: 28295 }, // 577582640
  Baselica: { x: -24196.9, y: 29737.1 }, // 925807232
  Borgallo: { x: -23168.6, y: 29256.1 }, // 7965832122
  Braia: { x: -22781.1, y: 31427.6 }, // 1003601994
  "Cargalla Inferiore": { x: -17379.8, y: 28997.5 }, // 1003601988
  "Cargalla Superiore": { x: -17420, y: 29261.1 }, // 1003601989
  Casalina: { x: -15378.3, y: 28549.8 }, // 1003601995
  "Gravagna Montale": { x: -15058.8, y: 32104.6 }, // 992050167
  "Groppoli (Cisa)": { x: -15950.9, y: 29783.7, district: "Groppoli" }, // 577576487
  "La Colla": { x: -19454.6, y: 29542.4 }, // 577511677
  Molinello: { x: -16645.7, y: 29158.7 }, // 577577486
  "Montelungo inferiore": { x: -17553.4, y: 31334.4 }, // 9215953699
  "Monti (Cisa)": { x: -24866.7, y: 29674.6, district: "Monti" }, // 925807321
  Navola: { x: -25016.8, y: 29900.8 }, // 925807053
  "Pian di Valle": { x: -24878.7, y: 30013.3 }, // 1003601990
  Poderi: { x: -19168.8, y: 29140.7 }, // 1003601992
  Polina: { x: -19063.3, y: 30451.5 }, // 577511676
  Pracchiola: { x: -13453.7, y: 29527 }, // 1003602009
  "Prà del Prete": { x: -23449.4, y: 28047.4 }, // 577582634
  "San Lorenzo": { x: -24389.9, y: 30013.7 }, // 7965832123
  Serra: { x: -25062.8, y: 29635 }, // 9215890804
  "Toplecca di Sopra": { x: -16477, y: 27577.8 }, // 1003602001
  "Toplecca di Sotto": { x: -16673.1, y: 27810.8 }, // 1003602011
  Vallingasco: { x: -15476.4, y: 33424.1 }, // 9216097434
  Versola: { x: -16429.3, y: 28251.1 }, // 1003601996
  Veserada: { x: -24598.9, y: 29784.4 }, // 1003601999
  "Villa Vecchia": { x: -19962.6, y: 29528.7 }, // 577511678
}

test("bounds and heightmap cover the play area", () => {
  const region = regionFromArgs([])
  assert.deepEqual(MAP.bounds, region.bounds)
  const { data, ...hm } = WHOLE.heightmap
  assert.deepEqual(MAP.heightmap, hm)
  // Its lattice counts from the region's anchor, west of its first node once Fivizzano grew it.
  assert.deepEqual([hm.ax ?? hm.x0, hm.ay ?? hm.y0], [region.anchor.x, region.anchor.y])
  assert.equal(data.length, hm.cols * hm.rows)
  assert.ok(hm.x0 <= MAP.bounds.minX && hm.x0 + (hm.cols - 1) * hm.cell >= MAP.bounds.maxX)
  assert.ok(hm.y0 <= MAP.bounds.minY && hm.y0 + (hm.rows - 1) * hm.cell >= MAP.bounds.maxY)
  // The listed tiles' nodes, from the floor of the sea off the coast's south-west corner (−16.0 m at
  // (−15248, −15000), issue #21; −11.0 m in the Gulf of La Spezia in Sarzana's box, issue #20), to the Alpe di Succiso beyond the Emilian border in
  // Comano's tiles (2018.3 m at (5244, 19000), issue #23; 2016 m on its OSM node), none as low as the
  // junk Emilia-Romagna's DTM gives outside its region (−71.8 m); the notch's, which no tile holds,
  // are 0 in the joined map.
  const listed = listedNodes(hm, MAP.tiles)
  for (let k = 0; k < data.length; k++) {
    const v = data[k]!
    assert.ok(
      listed[k] === 1 ? Number.isInteger(v) && v > -170 && v < 20300 : v === 0,
      `node ${k}: ${v}`,
    )
  }
})

// Regression: rounded to the metre, neighbouring lattice trees could land on one spot (drawn and collided twice).
test("trees: inside the bounds, at most one per spot", () => {
  // 18,207,421 trees today, more than a JS Set holds (2^24 = 16,777,216): each spot as one number
  // in a typed array, sorted, repeats nowhere when no neighbours are equal.
  const { trees } = WHOLE
  const spots = new Float64Array(trees.length / 3)
  for (let i = 0; i < trees.length; i += 3) {
    const x = trees[i]!,
      y = trees[i + 1]!
    assert.ok(inside(x, y), `tree at ${x},${y}`)
    spots[i / 3] = x * 65536 + y
  }
  spots.sort()
  for (let k = 1; k < spots.length; k++)
    if (spots[k] === spots[k - 1]) assert.fail(`two trees on spot ${spots[k]}`)
})

test("heightAt: station on the valley floor, Monzone Alto on its spur", () => {
  const station = heightAt(STATION.x, STATION.y),
    alto = heightAt(ALTO.x, ALTO.y)
  assert.ok(station > 205 && station < 225, `station ${station}`)
  assert.ok(alto > 270 && alto < 310, `alto ${alto}`)
  assert.equal(heightAt(-1e6, -1e6), heightAt(MAP.bounds.minX, MAP.bounds.minY)) // clamped
})

test("player spawn and parked cars are inside the play area, clear of walls and off traffic lanes", () => {
  const spots = [MAP.spawns.player, ...MAP.spawns.parked]
  // Counted in lucido's rectangle, the bounds lucido's map was checked on: a spot is kept by its own
  // place (spawns.ts), so a part added beside it moves only those near the seam.
  const lucido = MAP.spawns.parked.filter((p) => inRects([PARTS[0]!.rects[0]!], p.x, p.y))
  assert.ok(lucido.length >= 700 && lucido.length <= 950, `${lucido.length} parked on lucido`)
  // Each village's own district, not one of its name: Aulla's Bardine shares Fivizzano's.
  const parkedIn = new Set(MAP.spawns.parked.map((s) => districtAt(s.x, s.y)))
  // A known limit (issue #21): Cà della Vacca (node 616625011) has one kerbside spot, (−9181.1,
  // −5934.1), 401 m from its node inside its 440 m disc, and since the coast's part brought the
  // town Castelnuovo Magra into play (its node 1.3 km south) that town's 1,170 m disc, fitted to
  // its buildings out to TOWN_REACH, holds the spot at 1000/1170 = 0.85 of its radius against the
  // hamlet's 0.91, so the nearest rim names it the town's. Three rounds tried on the fit
  // (districts.ts) over the built map's buildings: TOWN_REACH 1000 m (800 m) names the spot the
  // hamlet's, but pulls every town's disc in (Sarzana's 1,090 to 830 m, Aulla's 1,030 to 840 m),
  // the 203 buildings the Fortezza della Brunella took at 1000 m that the user's 1200 m
  // (issue #19) gave back; a village disc's cap of 500 m (from 600) changes neither disc; a town's
  // cap of 1100 m leaves the spot the town's (0.909 against 0.911), and 1000 m returns it but cuts
  // Sarzana's and Aulla's discs to 1,000 m. The check asserts it still has no parking, so a fix
  // fails it until the entry is dropped.
  const NO_PARKING: ReadonlySet<string> = new Set(["Cà della Vacca"])
  for (const [name, p] of Object.entries(VILLAGES))
    assert.equal(parkedIn.has(districtAt(p.x, p.y)), !NO_PARKING.has(name), `parking in ${name}`)
  // A spot stands on the ground: a deck's parapets over it count only within ONE_LEVEL of it, as the
  // build's clearance (spawns.ts) and the game's bodies meet them. Aulla's spot by Via Chiosi
  // (−13593.1, 4595.9) lies under the A15's twin viaducts 136414829 and 311245878, between their
  // parapets at 98.2 and 99.6 m, over its ground at 86.8 m.
  for (const s of spots) {
    const ground = () => heightAt(s.x, s.y)
    assert.ok(inPlay(s.x, s.y), JSON.stringify(s))
    assert.ok(
      clear("walk", s.x, s.y, 1.2, ground) && clear("drive", s.x, s.y, 1.2, ground),
      JSON.stringify(s),
    )
  }
  const police = MAP.spawns.police!
  assert.ok(
    hypot(MAP.spawns.player.x - police.x, MAP.spawns.player.y - police.y) < 40,
    "player near the Carabinieri",
  )
  // Regression: spread over five villages, the hash draw left Monzone's station without a spot within 50 m.
  assert.ok(
    MAP.spawns.parked.filter((p) => hypot(p.x - police.x, p.y - police.y) < 40).length >= 2,
    "two parked spots by the Carabinieri",
  )
  const lanes = graph.trafficEdges.map((e) => {
    const { a, b, road } = edgeAt(e)
    return {
      ax: nodeAt(a).x,
      ay: nodeAt(a).y,
      bx: nodeAt(b).x,
      by: nodeAt(b).y,
      half: WHOLE.roads[road]!.w / 2,
    }
  })
  const lanesNear = bucketed(lanes, (l) => [l.ax, l.ay, l.bx, l.by], 10)
  // The build keeps a car's corners off every road's carriageway on its unrounded geometry; the
  // spot (x and y to 0.1 m, its angle to 0.001) and the graph's nodes are each written rounded,
  // which moves a corner toward a road by up to 2 · 0.0707 + 0.001 m, so it may read up to 0.15 m
  // in. Aulla's part first showed it: two of its spots read 0.06 m in.
  for (const p of MAP.spawns.parked) {
    const c = Ops.cos(p.angle),
      s = Ops.sin(p.angle)
    for (const [u, v] of [
      [0, 0],
      [1.85, 0.85],
      [1.85, -0.85],
      [-1.85, 0.85],
      [-1.85, -0.85],
    ] as const) {
      const x = p.x + c * u - s * v,
        y = p.y + s * u + c * v
      for (const l of lanesNear(x, y))
        assert.ok(
          segmentDistance(l, x, y) >= l.half - 0.15,
          `parked ${JSON.stringify(p)} on a lane`,
        )
    }
  }
})

/**
 * Road `i`'s surface (`roadLevel`) where wall `s` stands nearest (x, y), else at (x, y): a car
 * touching the wall stands within half its width of it, while the sample is up to w/2 off it, and a
 * road climbing beside a deck or off its end stands there up to w/2 times its grade off its level at
 * the sample (the A15's 85958274 by the walls under its bridge 85958239's north end at (−14766,
 * 9460): 91.60 m at the sample, 91.83 m at the wall, which stands at 89.6 m).
 */
const levelAt = (i: number, s: Segment, x: number, y: number) => {
  const ex = s.bx - s.ax,
    ey = s.by - s.ay,
    t = Math.max(0, Math.min(1, ((x - s.ax) * ex + (y - s.ay) * ey) / (ex * ex + ey * ey || 1)))
  return roadLevel(i, s.ax + ex * t, s.ay + ey * t) ?? roadLevel(i, x, y)
}

test("walls: none on a road; only buildings and barriers come inside w/2", () => {
  assert.ok(WHOLE.walls.walk.length > 0 && WHOLE.walls.drive.length > 0)
  const near = (x: number, y: number, ring: ReadonlyArray<number>, d: number) =>
    inRing(x, y, ring) || segsOf(ring, true).some((s) => segmentDistance(s, x, y) < d)
  // A barrier's walls are its edges cut into pieces of at most 16 m, each end rounded to 0.1 m
  // (`pushSplit` in wall-pieces.ts): up to 0.071 m off the barrier's line. At 0.05 m a guard rail
  // along the deck of the Ponte "Magra" (1512164527), opened 1.2 m each side of the track 121716422
  // under it, read as a terrain wall on the track at (−19137.7, −213.4) (issue #20).
  const BARRIER_TOL = 0.075
  const buildings = bucketed(WHOLE.buildings, (b) => b.outer, 0.35),
    barriers = bucketed(WHOLE.barriers, (b) => b.pts, BARRIER_TOL)
  const fixed = (s: Segment) => {
    const on = (x: number, y: number) =>
      buildings(x, y).some((b) => near(x, y, b.outer, 0.35)) ||
      barriers(x, y).some((b) => segsOf(b.pts).some((q) => segmentDistance(q, x, y) < BARRIER_TOL))
    return on(s.ax, s.ay) && on(s.bx, s.by)
  }
  WHOLE.roads.forEach((r, i) => {
    if (r.tunnel === true) return
    for (const { x, y } of samples(r.pts, 2)) {
      if (outlineDistance(x, y) < 10) continue // road-exit caps
      const where = `${r.cls} ${r.id} at ${x.toFixed(1)},${y.toFixed(1)}`
      // On the road's level: a bridge's parapets over it stand on the deck's.
      const z = () => roadLevel(i, x, y)
      assert.ok(clear("walk", x, y, Math.min(0.6, r.w / 2), z), `walk wall on ${where}`)
      if (isDrivable(r.cls))
        assert.ok(clear("drive", x, y, 1, z), `drive wall within 1 m of ${where}`)
      const h = r.w / 2 - 0.05
      for (const kind of isDrivable(r.cls) ? (["walk", "drive"] as const) : (["walk"] as const))
        for (const s of wallsNear(kind, x - h, y - h, x + h, y + h)) {
          if (segmentDistance(s, x, y) >= h) continue
          const on = s.level === undefined ? undefined : levelAt(i, s, x, y)
          if (on === undefined || meets(s, on))
            assert.ok(fixed(s), `terrain/trunk ${kind} wall inside w/2 of ${where}`)
        }
    }
  })
})

test("building interiors are closed: walking or driving in from the nearest road stops at the outline", () => {
  const roads = bucketed(
    WHOLE.roads.flatMap((r) => segsOf(r.pts)),
    (s) => [s.ax, s.ay, s.bx, s.by],
    40,
  )
  for (const b of WHOLE.buildings) {
    const xs = b.outer.filter((_, i) => i % 2 === 0),
      ys = b.outer.filter((_, i) => i % 2 === 1)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    // Only roads within the 40 m search radius of the footprint can matter (same order, same ties).
    const centrelines = roads(x0, y0, x1, y1).filter(
      (s) =>
        Math.max(s.ax, s.bx) >= x0 - 40 &&
        Math.min(s.ax, s.bx) <= x1 + 40 &&
        Math.max(s.ay, s.by) >= y0 - 40 &&
        Math.min(s.ay, s.by) <= y1 + 40,
    )
    // Interior target: the grid point deepest inside the footprint, away from any lane through it.
    let tx = 0,
      ty = 0,
      depth = 0
    for (let x = x0; x <= x1; x += 0.5)
      for (let y = y0; y <= y1; y += 0.5) {
        if (
          !inRing(x, y, b.outer) ||
          (b.holes ?? []).some((h) => inRing(x, y, h)) ||
          centrelines.some((s) => segmentDistance(s, x, y) < 2)
        )
          continue
        const d = Math.min(...segsOf(b.outer, true).map((s) => segmentDistance(s, x, y)))
        if (d > depth) [tx, ty, depth] = [x, y, d]
      }
    if (depth < 0.8) continue
    // Starts on the roads' centrelines outside the footprint within 40 m, nearest first (ties in order).
    const starts: Array<{ readonly x: number; readonly y: number; readonly d: number }> = []
    for (const s of centrelines)
      for (let t = 0; t <= 1; t += 0.05) {
        const x = s.ax + (s.bx - s.ax) * t,
          y = s.ay + (s.by - s.ay) * t,
          d = hypot(x - tx, y - ty)
        if (d < 40 && !inRing(x, y, b.outer)) starts.push({ x, y, d })
      }
    starts.sort((p, q) => p.d - q.d)
    for (const [kind, r] of [
      ["walk", 0.35],
      ["drive", 0.9],
    ] as const) {
      // From the nearest the body stands clear at: one already in two walls is pushed out by them in
      // the order the broad phase hands them, which a grown region moves (the car's 0.9 m on a 1.5 m
      // path between a house and a bank at Monte dei Bianchi went in on the 2-part map, out on lucido's).
      const start = starts.find((q) => clear(kind, q.x, q.y, r))
      if (start === undefined) continue
      let p = { x: start.x, y: start.y }
      for (let step = 0; step < 400; step++) {
        const dx = tx - p.x,
          dy = ty - p.y,
          d = hypot(dx, dy)
        if (d < 0.05) break
        const k = Math.min(1, 0.25 / d),
          q = moveCircles(
            p,
            [{ x: 0, y: 0 }],
            { x: dx * k, y: dy * k },
            r,
            wallsNear(kind, p.x - 2, p.y - 2, p.x + 2, p.y + 2),
          )
        if (hypot(q.position.x - p.x, q.position.y - p.y) < 1e-3) break
        p = q.position
      }
      assert.ok(
        hypot(p.x - tx, p.y - ty) > 0.5,
        `${kind} gets inside building ${b.id} at ${tx},${ty}`,
      )
    }
  }
})

/**
 * The nearest points of two flat outer rings: from each one's vertices to the other's edges, the
 * distance between them, m, and the two points.
 */
const ringGap = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
  let gap = { d: Number.MAX_VALUE, x0: 0, y0: 0, x1: 0, y1: 0 }
  for (const [p, q] of [
    [a, b],
    [b, a],
  ] as const)
    for (let i = 0; i < p.length; i += 2)
      for (const s of segsOf(q, true)) {
        const x = p[i]!,
          y = p[i + 1]!,
          t = segT(x, y, s.ax, s.ay, s.bx, s.by),
          nx = s.ax + (s.bx - s.ax) * t,
          ny = s.ay + (s.by - s.ay) * t,
          d = hypot(nx - x, ny - y)
        if (d < gap.d) gap = { d, x0: x, y0: y, x1: nx, y1: ny }
      }
  return gap
}
/**
 * Whether the gap from (x0, y0) to (x1, y1) between two road clip pieces of one surveyed footprint
 * lies in the corridors `clipBuildings` cut out of it: every point of it, every 0.25 m, within the
 * half-width (`corridorHalf`) and the cut's slack (`CUT_SLACK`) of a road that clips (`clips`). A
 * corridor parts the pieces across its width or, a road along the footprint's edge, along its
 * length: a fixed 6 m, set when the widest gap on Lunigiana was 4.11 m (Via San Rocco's 2.4 m
 * corridor along a house by Viano, −284056255555745), failed the A15's toll canopy by Pontremoli
 * (−661966131222167), which its 7 m ramp 1416343424, a motor road cut whole, parts 6.98 m wide.
 */
const acrossCorridors = (
  { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number },
  roads: ReadonlyArray<{ readonly half: number; readonly line: ReadonlyArray<Segment> }>,
) => {
  const n = Math.max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / 0.25))
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n,
      y = y0 + ((y1 - y0) * k) / n
    if (!roads.some((r) => r.line.some((s) => segmentDistance(s, x, y) <= r.half + CUT_SLACK)))
      return false
  }
  return true
}

test("buildings: no two share an id unless they are pieces of one footprint, nor an outline, and none of OSM stands on a DBT unit, on Lunigiana, Cesena and the L", (t) => {
  // The test regions are built into test-maps/ by `pnpm maps`; CI, which sets CI=true, always builds them.
  const maps: ReadonlyArray<readonly [string, JoinedMap]> = [
    ["Lunigiana", WHOLE],
    ["Cesena", wholeMap("cesena")],
    ...builtTestMaps(t).map(([name, url]) => [name, readWholeMap(url)] as const),
  ]
  for (const [name, { buildings, roads }] of maps) {
    const clipping = roads
      .filter(clips)
      .map((r) => ({ half: corridorHalf(r), line: segsOf(r.pts), box: ringBox(r.pts) }))
    const byId = Map.groupBy(buildings, (b) => b.id)
    for (const [id, pieces] of byId) {
      if (pieces.length < 2) continue
      // Pieces of one footprint: a surveyed unit cut by a road (`clipBuildings`), or for OSM also
      // the outer rings of one multipolygon (Cesena's relations 1083815 and 2026837), any distance apart.
      const [first] = pieces
      for (const p of pieces)
        assert.deepEqual(
          [p.kind, p.name, p.style, p.ruins, p.tint],
          [first!.kind, first!.name, first!.style, first!.ruins, first!.tint],
          `${name}: building ${id}`,
        )
      if (id > 0) continue
      const [bx0, by0, bx1, by1] = ringBox(pieces.flatMap((p) => p.outer))
      const near = clipping.filter(
        ({ half, box }) =>
          box[0] <= bx1 + half &&
          box[2] >= bx0 - half &&
          box[1] <= by1 + half &&
          box[3] >= by0 - half,
      )
      for (const p of pieces) {
        const gap = pieces
          .filter((q) => q !== p)
          .map((q) => ringGap(p.outer, q.outer))
          .reduce((a, b) => (b.d < a.d ? b : a))
        assert.ok(
          acrossCorridors(gap, near),
          `${name}: building ${id} has a piece ${gap.d.toFixed(2)} m from the others, across no road's corridor at (${gap.x0.toFixed(1)}, ${gap.y0.toFixed(1)})`,
        )
      }
    }
    // Regression: two comuni's DBT archives of one survey hold the same units, and the map drew 528
    // of Minucciano's and Giuncugnano's twice, under each comune's ids.
    const outlines = Map.groupBy(buildings, (b) => b.outer.join(","))
    for (const [, same] of outlines)
      assert.equal(
        same.length,
        1,
        `${name}: buildings ${same.map((b) => b.id).join(", ")} share one outline`,
      )
    // Regression: the mapped area kept the copy of a Minucciano zone that Giuncugnano's archive cut
    // at its edge, so 7 OSM buildings by the Carpinelli road stood on the DBT's own units.
    const dbt = buildings
      .filter((b) => b.id < 0 && Math.floor(-b.id / 4294967296 / 65536) === SOURCES.dbt2k)
      .map((b) => ({ id: b.id, outer: b.outer, box: ringBox(b.outer) }))
    for (const { id, outer } of buildings.filter((b) => b.id > 0)) {
      let x = 0,
        y = 0
      for (let k = 0; k < outer.length; k += 2) {
        x += outer[k]!
        y += outer[k + 1]!
      }
      x /= outer.length / 2
      y /= outer.length / 2
      const under = dbt.find(
        (d) =>
          x >= d.box[0] && y >= d.box[1] && x <= d.box[2] && y <= d.box[3] && inRing(x, y, d.outer),
      )
      assert.equal(under, undefined, `${name}: OSM building ${id} stands on DBT unit ${under?.id}`)
    }
  }
})

test("traffic graph: one component reaching the station, Monzone Alto and the villages, edges clear of walls, exits inside the caps", () => {
  const chord = (e: number): Segment => {
    const { a, b } = edgeAt(e)
    return {
      ax: nodeAt(a).x,
      ay: nodeAt(a).y,
      bx: nodeAt(b).x,
      by: nodeAt(b).y,
    }
  }
  const near = (p: { x: number; y: number }, r: number) =>
    graph.trafficEdges.some((e) => segmentDistance(chord(e), p.x, p.y) < r)
  assert.ok(near(STATION, 30) && near(ALTO, 60))
  // Sarzana's and Arcola's town nodes stand in their pedestrian centres (OSM highway=pedestrian,
  // walked as paths): Via Circonvallazione passes 106.1 m north of Sarzana's, a residential street
  // (way 1116520102) 87.5 m west-south-west of Arcola's. Castiglione del Terziere's lanes are paths
  // too (OSM ways 462517204 and 1204961998): the road, Via Chiappucci (way 66745286), ends 133.5 m
  // north-north-east of its node.
  const reach: Readonly<Record<string, number>> = {
    Sarzana: 110,
    Arcola: 90,
    "Castiglione del Terziere": 140,
  }
  for (const [name, p] of Object.entries(VILLAGES))
    assert.ok(near(p, reach[name] ?? 80), `no traffic near ${name}`)
  const traffic = new Set(graph.trafficEdges)
  const seen = new Set([graph.edgeA(graph.trafficEdges[0]!)])
  for (const stack = [...seen]; stack.length > 0;)
    for (const e of graph.edgesAt(stack.pop()!)) {
      if (!traffic.has(e)) continue
      for (const n of [graph.edgeA(e), graph.edgeB(e)])
        if (!seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
    }
  assert.ok(
    graph.trafficEdges.every((e) => seen.has(graph.edgeA(e)) && seen.has(graph.edgeB(e))),
    "traffic is connected",
  )
  assert.ok(
    Array.from({ length: graph.edgeCount }, (_, e) => edgeAt(e)).every(
      (e) => e.length > 0 && e.length <= 25.5 && e.road < WHOLE.roads.length,
    ),
  )
  assert.ok(graph.walkEdges.length > graph.trafficEdges.length)
  assert.ok(
    graph.walkEdges.every((e) => !isMotorRoad(WHOLE.roads[graph.edgeRoad(e)]!)),
    "a walk edge on a motor road",
  )
  // On each edge's road's level: a bridge's parapets over it stand on the deck's.
  for (const e of graph.trafficEdges)
    for (const { x, y } of samples([chord(e).ax, chord(e).ay, chord(e).bx, chord(e).by], 1)) {
      const road = graph.edgeRoad(e)
      assert.ok(
        clear("drive", x, y, 1, () => roadLevel(road, x, y)),
        `traffic edge ${e} within 1 m of a drive wall at ${x.toFixed(1)},${y.toFixed(1)}`,
      )
    }
  allNodes().forEach((n, i) => {
    const edges = graph.edgesAt(i).filter((e) => traffic.has(e))
    assert.ok(
      edges.length !== 1 ||
        clear("drive", n.x, n.y, 2.3, () => roadLevel(graph.edgeRoad(edges[0]!), n.x, n.y)),
      `a car at traffic dead end ${i} (${n.x},${n.y}) touches a wall`,
    )
  })
})

test("profiles: class grades (1.5x relaxed at most), deck and underpass clearances, no perched water", () => {
  // 1.5 x each class's grade limit (ROAD_PASSES), plus the 0.1 m the map rounds elevations to over
  // the 8 m measured; the rail's, plus slack where two junction pins conflict.
  const limit: Record<string, number> = {
    ...Object.fromEntries(
      ROAD_PASSES.flatMap((p) => p.classes.map((cls) => [cls, 1.5 * p.grade + 0.1 / 8])),
    ),
    rail: 0.0425,
  }
  for (const cls of ROAD_CLASSES)
    assert.ok(
      limit[cls] !== undefined || cls === "path" || cls === "steps",
      `${cls} has no grade limit`,
    )
  const ends = bucketed(WHOLE.roads, (r) => r.pts, 0.1)
  /** Whether vertex k of `pts` lies on another road: a junction a road profiled before it may pin. */
  const shared = (pts: ReadonlyArray<number>, k: number) => {
    const x = pts[2 * k]!,
      y = pts[2 * k + 1]!
    return ends(x, y).some(
      (q) => q.pts !== pts && segsOf(q.pts).some((sg) => segmentDistance(sg, x, y) < 0.1),
    )
  }
  /** Both ends on another road: a link whose two junctions were set by roads profiled before it. */
  const pinned = (pts: ReadonlyArray<number>) => shared(pts, 0) && shared(pts, pts.length / 2 - 1)
  /** The survey's ground (the uncarved DTM the build starts from), read only for a steep pinned stretch. */
  let dem: Dem | undefined
  const LUNIGIANA = regionFromArgs([])
  /**
   * Whether vertices i…j of `r` (arc lengths `s`) lie in a stretch between two junctions that the fit
   * drew straight (pins it cannot meet within the grade: the line between them), over ground the
   * survey reads climbing steeper than `max` itself: old lanes straight up a village's hillside
   * (Sercognano's Via Vittorio Emanuele at 29 % on the LiDAR, the lane down from Posara at 43 %).
   */
  const steepPinned = (r: Road, s: ReadonlyArray<number>, i: number, j: number, max: number) => {
    let a = i,
      b = j
    while (a > 0 && !shared(r.pts, a)) a--
    while (b + 1 < r.z.length && !shared(r.pts, b)) b++
    if (!shared(r.pts, a) || !shared(r.pts, b)) return false
    const line = (k: number) => r.z[a]! + ((r.z[b]! - r.z[a]!) * (s[k]! - s[a]!)) / (s[b]! - s[a]!)
    for (let k = a; k <= b; k++) if (Math.abs(r.z[k]! - line(k)) >= 0.15) return false
    dem ??= loadDtm(join(import.meta.dirname, "../../../..", dtmDir(LUNIGIANA)), LUNIGIANA)
    const ground = (k: number) => dem!.at(r.pts[2 * k]!, r.pts[2 * k + 1]!)
    return Math.abs(ground(b) - ground(a)) / (s[b]! - s[a]!) > max
  }
  // Sarzana's part's three links drawn straight between two junctions they cannot meet within the
  // grade, over ground the survey reads gentler (issue #20; the user's choice, after three rounds of
  // fixes, to list them as known limits): Via Emiliana 135711072 at 59.1% and 205932313 at 53.5%,
  // each between a junction pinned at the ground and a deck's end whose clearance was fitted later,
  // and the 16 m secondary 1571048638 in a junction's knot at (−22214, −911), 21.1% where the
  // survey climbs 15.6%, the road it leaves (42178953) ending 1.65 m under the ground. Each must
  // still climb past its limit, so a fix drops it from here.
  const steepKnown = new Map<number, boolean>([
    [135711072, false],
    [205932313, false],
    [1571048638, false],
  ])
  const steep: string[] = []
  for (const r of [...WHOLE.roads, ...MAP.rail.map((q) => ({ ...q, cls: "rail" }))]) {
    const max = limit[r.cls]
    if (max === undefined) continue
    const s = [0]
    for (let i = 1; i < r.z.length; i++)
      s.push(
        s[i - 1]! + hypot(r.pts[2 * i]! - r.pts[2 * i - 2]!, r.pts[2 * i + 1]! - r.pts[2 * i - 1]!),
      )
    // A track shortcut between two bends of one quarry road (Carrara side of the Sagro) can only be the straight line between them.
    const straight = r.z.every(
      (z, i) => Math.abs(z - r.z[0]! - ((r.z.at(-1)! - r.z[0]!) * s[i]!) / s.at(-1)!) < 0.15,
    )
    if (r.cls === "track" && straight && pinned(r.pts)) continue
    for (let i = 0; i < r.z.length; i++)
      for (let j = i + 1; j < r.z.length; j++)
        if (s[j]! - s[i]! >= 8) {
          const g = Math.abs(r.z[j]! - r.z[i]!) / (s[j]! - s[i]!)
          const within: boolean =
            g <= max || (r.cls !== "rail" && steepPinned(r as Road, s, i, j, max))
          if (r.cls !== "rail" && steepKnown.has(r.id)) {
            if (!within) steepKnown.set(r.id, true)
          } else if (!within)
            steep.push(
              `${r.cls} ${r.id} grade ${(g * 100).toFixed(1)}% at ${r.pts[2 * i]},${r.pts[2 * i + 1]}`,
            )
          break
        }
  }
  assert.deepEqual(steep, [], `${steep.length} links climb past their class grade`)
  for (const [id, climbs] of steepKnown)
    assert.ok(climbs, `${id} keeps its class grade now: drop it from the known steep links`)
  const decks = [
    ...WHOLE.roads.filter((r) => r.bridge === true),
    ...MAP.rail.filter((r) => r.bridge === true),
  ]
  for (const w of WHOLE.water)
    for (const d of decks)
      for (const c of crossings(w.pts, d.pts)) {
        const gap = zAt(d.z, c.j, c.u) - zAt(w.z, c.i, c.t)
        // The build keeps the clearance by lowering the water under the deck (`capUnderDecks`), but
        // none under the sea's level (`aboveSea`): the 24 decks of the coast's plain over a canal or
        // the Magra's estuary held at 0 m (the Ponte della Colombiera 162856704 at 2.0 m, the
        // Luni plain's bridges at 0.5-2.2 m, 0.65 m the least) stand where the ground does, over the water.
        const held = zAt(w.z, c.i, c.t) <= SEA_LEVEL
        assert.ok(
          held ? gap > 0 : gap >= 2.4,
          `bridge ${d.id} only ${gap.toFixed(1)} m over water ${w.id}`,
        )
      }
  // A road under the rail keeps its maxheight (UNDERPASS untagged) plus 0.6 m: a sign gives a lower
  // clearance under Sarzana's tracks (Via Ghiarettolo's and Via Madonna dei Mari's underpasses at
  // 2 m, Via Caduti del Lavoro's and Via Penten's at 2.9 m: rail-levels.ts).
  for (const rl of MAP.rail)
    for (const rd of WHOLE.roads)
      if (rl.bridge === true || rd.tunnel === true)
        for (const c of crossings(rl.pts, rd.pts)) {
          const gap = zAt(rl.z, c.i, c.t) - zAt(rd.z, c.j, c.u)
          assert.ok(
            gap >= (rd.maxheight ?? UNDERPASS) + 0.6,
            `rail ${rl.id} only ${gap.toFixed(1)} m over road ${rd.id}`,
          )
        }
  // A road under a road bridge keeps its maxheight (4 m untagged) plus a 1.5 m deck (road-levels.ts).
  // The track bridge 99473194 over the A12's two carriageways at (−15376, −4706), a known limit
  // (levels.map-test.ts), must still fall short, so a fix drops it from here.
  const shortfalls = overpassShortfalls(WHOLE.roads),
    shortKnown = (s: string) => s.startsWith("track bridge 99473194 ")
  assert.deepEqual(
    shortfalls.filter((s) => !shortKnown(s)),
    [],
  )
  assert.ok(
    shortfalls.some(shortKnown),
    "99473194 clears the A12 now: drop it from the known shortfalls",
  )
  // A road bridge over the rail clears the ATR 220 (4.185 m over the rail head, 0.12 m over the
  // bed) under its 0.9 m deck, with 0.3 m to spare (rail-levels.ts; the Equi Terme overpass left
  // the roof 0.46 m in the deck). Pontremoli's part's one crossing no rule clears (issue #24; the
  // user's choice, after three rounds of fixes, to list it as a known limit): Via Ai Cappuccini's
  // bridge 285979342 over the rail 54568025 by Pontremoli's station, 5.25 m, a straight 16.9 m deck
  // from the junction the oneways pin on the cutting's bank to its east end at 241.2 m, which the
  // junction-reach limit (the rail and 5.5 m, less the class's grade back to the end) leaves 0.15 m
  // short; over its twin 417607892 it clears (5.58 m). It must still fall short, so a fix drops it.
  const railKnown = new Map([["285979342/54568025", false]])
  for (const rl of MAP.rail)
    for (const rd of WHOLE.roads)
      if (rd.bridge === true && rl.tunnel !== true && rl.bridge !== true)
        for (const c of crossings(rl.pts, rd.pts)) {
          const gap = zAt(rd.z, c.j, c.u) - zAt(rl.z, c.i, c.t),
            pair = `${rd.id}/${rl.id}`
          if (railKnown.has(pair)) {
            if (gap < 5.4) railKnown.set(pair, true)
          } else assert.ok(gap >= 5.4, `road ${rd.id} only ${gap.toFixed(2)} m over rail ${rl.id}`)
        }
  for (const [pair, short] of railKnown)
    assert.ok(short, `${pair} clears now: drop it from the known shortfalls over the rail`)
  const channels = bucketed(
    WHOLE.water.flatMap((o) => segsOf(o.pts).map((s) => ({ ...s, w: o.w }))),
    (s) => [s.ax, s.ay, s.bx, s.by],
    Math.max(...WHOLE.water.map((o) => o.w / 2 + 1)),
  )
  // A lake's water stands over its carved bed, up to 3 m under its level (water-areas.ts): a stream
  // within PERCH of the level of a lake round it is the lake's (dropPerched), as the stream through
  // the pond 560 m east of Soliera, 0.3 m under its level and 2.6 m over its bed.
  const lakes = bucketed(
    WHOLE.areas.filter((a) => a.level !== undefined),
    (a) => a.rings[0]!,
    0,
  )
  const lakeWater = (x: number, y: number, z: number) =>
    lakes(x, y).some(
      (a) => a.rings.filter((r) => inRing(x, y, r)).length % 2 === 1 && z <= a.level! + PERCH,
    )
  for (const w of WHOLE.water)
    for (let i = 0; i < w.z.length; i++) {
      const x = w.pts[2 * i]!,
        y = w.pts[2 * i + 1]!
      const joins = channels(x, y).some((s) => s.w > w.w && segmentDistance(s, x, y) < s.w / 2 + 1)
      if (!joins && !lakeWater(x, y, w.z[i]!))
        assert.ok(
          w.z[i]! - heightAt(x, y) <= 2.5,
          `water ${w.id} perched ${(w.z[i]! - heightAt(x, y)).toFixed(1)} m at ${x},${y}`,
        )
    }
})

test("road names, classes, styles, area kinds and districts", () => {
  const labels = new Set(WHOLE.roads.flatMap((r) => [r.name, r.ref]))
  for (const name of [
    "SP59",
    "SP10",
    "SR445",
    "Via Riolo",
    "Via delle Cave",
    "Via Cesare Battisti",
  ])
    assert.ok(labels.has(name), name)
  assert.ok(
    WHOLE.roads.every(
      (r) =>
        (ROAD_CLASSES as ReadonlyArray<string>).includes(r.cls) && r.z.length * 2 === r.pts.length,
    ),
  )
  // OSM's primary, the SR445 della Garfagnana, keeps its class, but for its slip roads (OSM's
  // primary_link, folded into secondary: kinds.ts), each under 60 m: six at one junction by Lago
  // Fario, 173 m of its 24.5 km.
  const sr445 = WHOLE.roads.filter((r) => r.ref === "SR445")
  for (const r of sr445) {
    let length = 0
    for (let k = 2; k < r.pts.length; k += 2)
      length += hypot(r.pts[k]! - r.pts[k - 2]!, r.pts[k + 1]! - r.pts[k - 1]!)
    assert.ok(r.cls === "primary" || (r.cls === "secondary" && length < 60), `${r.id} ${r.cls}`)
  }
  assert.ok(sr445.filter((r) => r.cls === "primary").length > 50)
  assert.ok(
    WHOLE.buildings.every(
      (b) =>
        (BUILDING_STYLES as ReadonlyArray<string>).includes(b.style) &&
        b.tint >= 0 &&
        b.tint <= 3 &&
        b.h >= 1.5 &&
        b.h <= 45,
    ),
  )
  assert.ok(
    WHOLE.areas.every((a) => isAreaKind(a.kind)),
    "every area kind is one of AREA_KINDS",
  )
  // The Regione Toscana land cover: the sparse vegetation of the high slopes (it alone has it) and the bare rock of Pizzo d'Uccello.
  assert.ok(
    WHOLE.areas.some((a) => a.kind === "sparse"),
    "UCS sparse vegetation",
  )
  const uccello = MAP.pois.find((p) => p.kind === "natural=peak" && p.name === "Pizzo d'Uccello")!
  assert.ok(
    WHOLE.areas.some((a) => a.kind === "rock" && inRing(uccello.x, uccello.y, a.rings[0]!)),
    "Pizzo d'Uccello is bare rock",
  )
  // Regression: running on into the unmapped mountains, the road from Casciana lost the CTR name of its Ugliancaldo stretch.
  assert.ok(
    WHOLE.roads.some((r) => r.name === "Via di Ugliancaldo"),
    "Via di Ugliancaldo",
  )
  const names = new Set(MAP.districts.map((d) => d.name))
  for (const name of [
    "Monzone (Stazione)",
    "Monzone Alto",
    "Santa Lucia",
    "Torrignana",
    "Aiola",
    "Castello di Aiola",
    "Novicchia",
    "Acquanera",
  ])
    assert.ok(names.has(name), name)
  const centres = WHOLE.buildings.map((b) => {
    const n = b.outer.length / 2
    return {
      x: b.outer.filter((_, i) => i % 2 === 0).reduce((a, v) => a + v, 0) / n,
      y: b.outer.filter((_, i) => i % 2 === 1).reduce((a, v) => a + v, 0) / n,
    }
  })
  // A settlement's buildings, found by geometry rather than by OSM's place nodes (the discs' own
  // centres, so a village OSM leaves without a node, or tags `locality`, still counts against
  // them): those with 10 or more others within 150 m. The rest are farmhouses, mountain huts and
  // quarry sheds: 9% of lucido's and Fivizzano's part's buildings, 18% of Fosdinovo's. Sheds count
  // neither way: they stand in the fields round a village as among its houses, and the NC5's minor
  // buildings, every one a shed, are a third of Sarzana's part's (issue #20).
  const homes = centres.filter((_, k) => WHOLE.buildings[k]!.kind !== "shed")
  const near = bucketed(homes, (c) => [c.x, c.y], 0)
  const settled = homes.filter(
    (c) =>
      near(c.x - 150, c.y - 150, c.x + 150, c.y + 150).filter(
        (o) => hypot(o.x - c.x, o.y - c.y) <= 150,
      ).length > 10,
  )
  const covered = settled.filter((c) =>
    MAP.districts.some((d) => hypot(c.x - d.x, c.y - d.y) <= d.r),
  ).length
  // Most are inside a district disc: 84.2% (41,083 of 48,807 on 2026-11-21), 90.7% outside
  // Sarzana's part's rectangle, 75.3% inside it, whose plain sprawls between discs at the 600 m
  // cap (issue #20). Before Sarzana's part, every building counted and the cap at 400 m, 83.5%
  // (lucido's 90.0%, Fivizzano's part's 88.7%, Fosdinovo's 80.5%, where 24 of its 38 discs stood at
  // the cap and Ceserano's node is 506 m off its church).
  assert.ok(
    covered >= 0.8 * settled.length,
    `${covered}/${settled.length} settled buildings inside a district disc`,
  )
  assert.equal(districtAt(STATION.x, STATION.y).name, "Monzone (Stazione)")
  assert.equal(districtAt(ALTO.x, ALTO.y).name, "Monzone Alto")
  for (const [name, p] of Object.entries(VILLAGES))
    assert.equal(districtAt(p.x, p.y).name, "district" in p ? p.district : name)
  assert.ok(MAP.districts.includes(districtAt(MAP.bounds.maxX, MAP.bounds.minY))) // far corner: nearest rim
  // Regression: by the nearest rim, the HUD named Vinca on the summits above it; a wide Balzone disc then took Vinca's hairpins.
  for (const name of [
    "Monte Sagro",
    "Pizzo d'Uccello",
    "Cima Belfiore",
    "Monte Tondo",
    "La Pizza",
    "Monte Borra Grande",
  ]) {
    const peak = MAP.pois.find((p) => p.kind === "natural=peak" && p.name === name)!
    assert.equal(districtAt(peak.x, peak.y).name, name)
  }
  // Issue #19: the castles name their own districts, found by their OSM elements' names, and
  // Passo Alpicella, past the play area in Liguria, the play area's edge east of its col.
  for (const name of ["Castello di Giovagallo", "Castello di Bigliolo"])
    for (const p of MAP.pois.filter((q) => q.name === name))
      assert.equal(districtAt(p.x, p.y).name, name, `${p.kind} ${name}`)
  const alpicella = MAP.districts.find((d) => d.name === "Passo Alpicella")!
  let edge = alpicella.x
  while (!inPlay(edge, alpicella.y)) edge += 1
  assert.ok(edge - alpicella.x > alpicella.r, "the col's disc lies past the play area")
  assert.equal(districtAt(edge, alpicella.y).name, "Passo Alpicella")
  // Regression (issue #19): Aulla's disc, capped at 400 m round its node, left most of the town to
  // the nearest rim, so the Fortezza della Brunella's named 498 buildings past its own disc, out to
  // 1.9 km from Aulla's node. A town's disc reaches as far as its buildings: the fortress names its
  // hill alone, its own walls among it, and every building it names stands in its disc.
  const brunella = MAP.districts.find((d) => d.name === "Fortezza della Brunella")!
  const walls = centres.filter((_, k) => WHOLE.buildings[k]!.name === "Fortezza della Brunella")
  assert.ok(walls.length > 0)
  for (const c of walls)
    assert.equal(districtAt(c.x, c.y), brunella, `the fortress at (${c.x}, ${c.y})`)
  const fortressNames = centres.filter((c) => districtAt(c.x, c.y) === brunella)
  assert.ok(fortressNames.length > 0)
  for (const c of fortressNames)
    assert.ok(
      hypot(c.x - brunella.x, c.y - brunella.y) <= brunella.r,
      `(${c.x}, ${c.y}) named the fortress by its rim`,
    )
  // Issue #20: the Fortezza di Sarzanello, inside Sarzana's town disc, names its hill alone (OSM's
  // Fortezza Castracani, its area's point among it), every building it names in its disc; the fort
  // and the peaks name their own districts, found by their OSM ids (five peaks are Monte Grosso).
  const sarzanello = MAP.districts.find((d) => d.name === "Fortezza di Sarzanello")!
  const castracani = MAP.pois.find((p) => p.name === "Fortezza Castracani")!
  assert.equal(districtAt(castracani.x, castracani.y), sarzanello)
  for (const c of centres.filter((c) => districtAt(c.x, c.y) === sarzanello))
    assert.ok(
      hypot(c.x - sarzanello.x, c.y - sarzanello.y) <= sarzanello.r,
      `(${c.x}, ${c.y}) named the Fortezza di Sarzanello by its rim`,
    )
  for (const [id, name] of [
    [980696353, "Forte Bastia"],
    [9485751677, "Monte Grosso"],
    [10555505668, "Monte Boscoleto"],
  ] as const) {
    const p = MAP.pois.find((q) => q.id === id)
    assert.ok(p !== undefined, `${name}'s OSM node`)
    assert.equal(districtAt(p.x, p.y).name, name)
  }
  // Issue #22: the ridge's four peaks and five passes name their own districts, found by their OSM
  // nodes (Monte Sillara and Passo di Badignana the issue's acceptance).
  for (const [id, name] of [
    [26863972, "Monte Sillara"],
    [1453565765, "Nuda di Iera"],
    [279599290, "Monte Matto"],
    [279303239, "Monte Brusà"],
    [388404621, "Passo di Badignana"],
    [388404497, "Passo delle Guadine"],
    [388404897, "Passo Compione"],
    [402377446, "Valico di Collesino"],
    [1011214347, "Passo della Colletta"],
  ] as const) {
    const p = MAP.pois.find((q) => q.id === id)
    assert.ok(p !== undefined, `${name}'s OSM node`)
    assert.equal(districtAt(p.x, p.y).name, name)
  }
  // Issue #23: the passes, peaks, lake and castle of the Lagastrello and the Cerreto name their own
  // districts, found by their OSM elements (the issue's acceptance: the Lagastrello and the Cerreto),
  // the castle on its ruins 10693962691, inside the hamlet Castello's disc.
  for (const [id, name] of [
    [1922556207, "Passo del Lagastrello"],
    [262464234, "Passo del Cerreto"],
    [575728664, "Passo dell'Ospedalaccio"],
    [558561046, "Passo del Giogo"],
    [388405563, "Foce di Torsana"],
    [1297068142, "Monte Alto"],
    [1780176158, "Monte La Nuda"],
    [2452170908, "Punta Buffanaro"],
    [10693962691, "Castello di Comano"],
  ] as const) {
    const p = MAP.pois.find((q) => q.id === id)
    assert.ok(p !== undefined, `${name}'s OSM element`)
    assert.equal(districtAt(p.x, p.y).name, name)
  }
  // Regression (issue #23): at 60 m the castle's disc named only the inner 29-43 m of its ruins, the
  // hamlets' larger discs round it winning on districtAt's distance over radius, so its wall ring
  // (out to 51 m) read Castello or Croce. The ring 45 m out names the castle all round, and every
  // building it names stands on the ring, the hamlet keeping its houses (the nearest 66 m off).
  const ruins = MAP.pois.find((q) => q.id === 10693962691)!
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4
    const [x, y] = [ruins.x + 45 * Ops.cos(a), ruins.y + 45 * Ops.sin(a)]
    assert.equal(districtAt(x, y).name, "Castello di Comano", `the ring at (${x}, ${y})`)
  }
  for (const c of centres.filter((c) => districtAt(c.x, c.y).name === "Castello di Comano"))
    assert.ok(
      hypot(c.x - ruins.x, c.y - ruins.y) < 60,
      `(${c.x}, ${c.y}) named the castle off its ring`,
    )
  // The Lagastrello reservoir (relation 1363347): its district holds the middle of its water.
  const paduli = WHOLE.areas.find((a) => a.kind === "lake" && a.name === "Lago Paduli")!
  assert.ok(
    paduli.rings.some((ring) => inRing(662, 20365, ring)),
    "the issue's point is on the lake",
  )
  assert.equal(districtAt(662, 20365).name, "Lago Paduli")
  // The issue's acceptance: the built terrain at the Lagastrello's saddle (OSM node 1922556207, 1200
  // m on the SS665's sign) reads within 3 m of 1200 m.
  const saddle = MAP.pois.find((q) => q.id === 1922556207)!
  assert.ok(
    Math.abs(heightAt(saddle.x, saddle.y) - 1200) < 3,
    `the Lagastrello's saddle ${heightAt(saddle.x, saddle.y).toFixed(1)} m`,
  )
  // Issue #24: the Pieve di Sorano and the Castello di Rocca Sigillina name their own sites inside
  // Filattiera's and the hamlet's discs, found by their OSM ways, and every building of the pieve
  // and the castle stands in them.
  for (const [id, name] of [
    [699298865, "Pieve di Sorano"],
    [699299994, "Castello di Rocca Sigillina"],
  ] as const) {
    const p = MAP.pois.find((q) => q.id === id)
    assert.ok(p !== undefined, `${name}'s OSM way`)
    assert.equal(districtAt(p.x, p.y).name, name)
  }
  for (const b of WHOLE.buildings.filter(
    (q) => q.name === "Pieve di Santo Stefano" || q.name === "Castello di Rocca Sigillina",
  )) {
    let x = 0,
      y = 0
    for (let k = 0; k < b.outer.length; k += 2) {
      x += b.outer[k]!
      y += b.outer[k + 1]!
    }
    assert.equal(
      districtAt(x / (b.outer.length / 2), y / (b.outer.length / 2)).name,
      b.name === "Pieve di Santo Stefano" ? "Pieve di Sorano" : b.name,
      `${b.name} ${b.id}`,
    )
  }
  // Issue #21: the coast's landmarks name their own districts, found by their OSM elements (Monte
  // Bandita and Punta Bianca by their nodes; OSM names no element at the Foce del Magra, whose
  // disc is read at its own centre), the Roman city by the Capitolium, its museum and its theatre
  // in its relation 1174832, and the Roman villa, the tower and the castle stay their villages'.
  for (const [id, name] of [
    [3200895827, "Punta Bianca"],
    [3203018097, "Monte Bandita"],
    [909830978, "Antica Città Romana di Luni"],
    [77287965, "Antica Città Romana di Luni"],
    [77287942, "Antica Città Romana di Luni"],
    [1744836593, "Bocca di Magra"],
    [205909041, "Montemarcello"],
    [176200802, "Castelnuovo Magra"],
  ] as const) {
    const p = MAP.pois.find((q) => q.id === id)
    assert.ok(p !== undefined, `${name}'s OSM element ${id}`)
    assert.equal(districtAt(p.x, p.y).name, name)
  }
  const foce = LANDMARKS.find((l) => l.name === "Foce del Magra")!
  assert.equal(districtAt(foce.x, foce.y).name, "Foce del Magra")
  // Issue #25: the Cisa's part's passes and peaks name their own districts at their OSM nodes (the
  // Passo della Cisa and Monte Orsaro among them), all inside the play area, and the Santuario della
  // Madonna della Guardia (OSM way 180288931) names its church's two units inside the Cisa's disc.
  for (const [kind, name] of [
    ["natural=saddle", "Passo della Cisa"],
    ["natural=saddle", "Passo del Righetto"],
    ["natural=saddle", "Passo di Cirone"],
    ["natural=saddle", "Passo del Brattello"],
    ["natural=peak", "Monte Marmagna"], // a peak with a summit cross, man_made=cross too
    ["natural=peak", "Monte Orsaro"],
    ["natural=peak", "Monte Molinatico"],
  ] as const) {
    const p = MAP.pois.find((q) => q.kind === kind && q.name === name)
    assert.ok(p !== undefined, `${name}'s OSM node`)
    assert.equal(districtAt(p.x, p.y).name, name)
    const d = MAP.districts.find((q) => q.name === name)!
    assert.ok(inPlay(d.x, d.y), `${name}'s disc is centred in the play area`)
  }
  const santuario = MAP.pois.find((q) => q.id === 180288931)
  assert.ok(santuario !== undefined, "the Santuario's OSM way")
  assert.equal(districtAt(santuario.x, santuario.y).name, "Santuario della Madonna della Guardia")
  const church = WHOLE.buildings.filter((b) => b.name === "Santuario della Madonna della Guardia")
  assert.equal(church.length, 2, "the church's units")
  for (const b of church) {
    const [x, y] = ringCentre(b.outer)
    assert.equal(districtAt(x, y).name, "Santuario della Madonna della Guardia", `unit ${b.id}`)
  }
  // Issues #17 and #18: the passes name their own districts, Carpinelli's inside Casone Carpinelli's
  // disc.
  for (const name of [
    "Passo dei Carpinelli",
    "Passo di Tea",
    "Passo del Romito",
    "Foce del Cucco",
  ]) {
    const pass = MAP.pois.find((p) => p.kind === "natural=saddle" && p.name === name)
    assert.ok(pass !== undefined, `${name}'s OSM node`)
    assert.equal(districtAt(pass.x, pass.y).name, name)
  }
  // A landmark's disc holds its own ground against the villages round it (districts.ts's LANDMARKS):
  // only these overlap a village's, the passes, fortresses and pieve inside their villages' discs
  // (the user's choice for the Pieve di Sorano and the Castello di Rocca Sigillina, issue #24), the
  // three the 600 m cap brought within a village's rim (issue #20), Comano's part's (#23): the
  // saddle on Lagastrello's road, the reservoir by its houses and the castle among the hamlets', and
  // the coast's (#21): the Magra's mouth, 339 m from Bocca di Magra's node inside its 520 m disc,
  // which names no building or spot.
  const landmark = (d: (typeof MAP.districts)[number]) =>
    LANDMARKS.some((l) => l.name === d.name && l.x === d.x && l.y === d.y)
  assert.deepEqual(
    MAP.districts.flatMap((l) =>
      landmark(l)
        ? MAP.districts
            .filter((v) => !landmark(v) && hypot(l.x - v.x, l.y - v.y) < l.r + v.r)
            .map((v) => `${l.name} over ${v.name}`)
        : [],
    ),
    [
      "Passo dei Carpinelli over Casone Carpinelli",
      "Foce del Cucco over Monte Carboli",
      "Fortezza della Brunella over Aulla",
      "Castello di Bigliolo over Fertigliana",
      "Fortezza di Sarzanello over Sarzana",
      "Fortezza di Sarzanello over Bradia",
      "Passo del Lagastrello over Lagastrello",
      "Lago Paduli over Lagastrello",
      "Castello di Comano over Castello",
      "Castello di Comano over Croce",
      "Pieve di Sorano over Filattiera",
      "Castello di Rocca Sigillina over Rocca Sigillina",
      "Foce del Magra over Bocca di Magra",
    ],
  )
  // The Fortezza della Verrucola is the hamlet's, by the castle rule: its own disc holds it.
  assert.equal(districtAt(468, 9009).name, "Verrucola")
  assert.equal(districtAt(1379, -2603).name, "Vinca", "the SP59 hairpins below Vinca")
  // Regression: the I Pianelli locality (a hillside above the railway) took Equi Terme's station and spa.
  for (const p of MAP.pois.filter(
    (q) => q.kind === "railway=station" || q.name === "Terme di Equi",
  )) {
    if (p.name?.includes("Equi") === true)
      assert.equal(districtAt(p.x, p.y).name, "Equi Terme", `${p.kind} ${p.name}`)
  }
  // Regression: CTR names came out as "Via Xx Settembre" and "Via Castel Dell'aquila" (OSM spells it "Via Castel dell'Aquila").
  assert.ok(labels.has("Via Castel dell'Aquila") && labels.has("Via XX Settembre"))
  assert.ok(
    WHOLE.roads.every((r) => !/\b(Xx|Ii|Xxiv)\b|\b(Dell|Dall|Sull|Nell)'/.test(r.name ?? "")),
    "mis-cased street name",
  )
  // Regression: its stone-core disc sat 54 m off the castle, which came out plaster.
  assert.equal(WHOLE.buildings.find((b) => b.name === "Castello dell'Aquila")?.style, "stone")
})

test("the Carrara side's buildings come from the CTR 1:2000 of 2009", () => {
  // A surveyed building's id slot is its source and section (survey-ids.ts): the 2009 sheets'
  // section is 22D. readSurveys skips a missing source folder, so a build on a data/raw without
  // the 2009 sheets keeps OSM's buildings there and fails no other check.
  const slot = SOURCES.ctr2009 * 65536 + sheet2k("22D04").section
  const slotOf = (id: number) => (id < 0 ? Math.floor(-id / 4294967296) : undefined)
  assert.ok(
    WHOLE.buildings.some((b) => slotOf(b.id) === slot),
    "no building of the CTR 2009",
  )
  // The Chiesetta alpina, a 2009 unit in place of OSM's chapel 700633221.
  const church = WHOLE.buildings.find((b) => b.style === "church" && inRing(-441, -4844, b.outer))
  assert.ok(church !== undefined, "no church on (-441, -4844)")
  assert.equal(slotOf(church.id), slot, `${church.name} ${church.id}`)
})

// Regression: every way named Torrente Lucido was 8 m wide, up the Vinca valley to its source under the Garnerone.
test("Fivizzano's walled centre is stone: every building in its cores but the churches", () => {
  // Issue #17. OSM maps no city walls: the cores trace the walls' outline, each disc the smallest,
  // to 5 m, holding its buildings (STONE_CORES), so a building within 5 m of a disc's rim may stand
  // outside the walls.
  const cores = STONE_CORES.filter(
    ([x, y]) => Ops.hypot(x - VILLAGES.Fivizzano.x, y - VILLAGES.Fivizzano.y) < 500,
  )
  assert.equal(cores.length, 4)
  let inside = 0
  for (const b of WHOLE.buildings) {
    let x = 0,
      y = 0
    for (let k = 0; k < b.outer.length; k += 2) {
      x += b.outer[k]!
      y += b.outer[k + 1]!
    }
    x /= b.outer.length / 2
    y /= b.outer.length / 2
    if (!cores.some(([cx, cy, r]) => Ops.hypot(x - cx, y - cy) < r - 5)) continue
    inside++
    assert.equal(b.style, b.kind === "church" ? "church" : "stone", `${b.kind} ${b.id}`)
  }
  assert.ok(inside > 150, `${inside} buildings in Fivizzano's cores`)
})

test("Comano's part's cores are stone: no plaster in the five villages' discs", () => {
  // Issue #23. Each core a disc on the 2023 orthophoto (STONE_CORES); a building within 5 m of a
  // disc's rim may stand outside the outline. Comano's 160 m disc carries its hamlet's 189 buildings
  // (more than half in it: HAMLET, features.ts), so a rebuild that flipped four would lose it.
  const cores = STONE_CORES.filter(([x, y]) => x > -4500 && x < 9000 && y > 13000 && y < 22400)
  assert.equal(cores.length, 9)
  let inside = 0
  for (const b of WHOLE.buildings) {
    const [x, y] = ringCentre(b.outer)
    if (!cores.some(([cx, cy, r]) => hypot(x - cx, y - cy) < r - 5)) continue
    inside++
    assert.notEqual(b.style, "plaster", `${b.kind} ${b.id} at ${x.toFixed(0)},${y.toFixed(0)}`)
  }
  assert.ok(inside > 500, `${inside} buildings in Comano's part's cores`)
})

test("the coast's part's cores are stone: no plaster in the six villages' discs", () => {
  // Issue #21. Each core traced on the NC5's footprints (STONE_CORES); a building within 5 m of a
  // disc's rim may stand outside the outline. Ameglia's west disc (grown 20 m) and Ortonovo's ring
  // (15 m) carry their blocks (BLOCK_LINK and HAMLET, features.ts: the ring's 86 stone houses
  // against the 101 plaster ones its lanes join it to, and the ring's 44 against 49), so a rebuild
  // that flipped a few would turn the whole borgo plaster: 644 buildings turn stone, 189 in Ameglia
  // and 93 in Ortonovo.
  const cores = STONE_CORES.filter(([x, y]) => x > -15000 && y < -6100)
  assert.equal(cores.length, 16)
  let inside = 0
  for (const b of WHOLE.buildings) {
    const [x, y] = ringCentre(b.outer)
    if (!cores.some(([cx, cy, r]) => hypot(x - cx, y - cy) < r - 5)) continue
    inside++
    assert.notEqual(b.style, "plaster", `${b.kind} ${b.id} at ${x.toFixed(0)},${y.toFixed(0)}`)
  }
  assert.ok(inside > 350, `${inside} buildings in the coast's part's cores`) // 400 (2026-12-09)
})

test("the Cisa's part's cores are stone: no plaster in the seven villages' discs", () => {
  // Issue #25. Each core a disc on the 2010 orthophoto (STONE_CORES); a building within 5 m of a
  // disc's rim may stand outside the outline. A cluster of buildings 25 m apart takes its majority's
  // style (HAMLET, features.ts), so a rebuild that took Guinadi's block disc (the one that lifts its
  // cluster of 83 from 39 held to the 44 of 42 needed) would turn the village plaster.
  const cores = STONE_CORES.filter(([x, y]) => x < -14000 && y > 28000 && y < 33000)
  assert.equal(cores.length, 21)
  let inside = 0
  for (const b of WHOLE.buildings) {
    const [x, y] = ringCentre(b.outer)
    if (!cores.some(([cx, cy, r]) => hypot(x - cx, y - cy) < r - 5)) continue
    inside++
    assert.notEqual(b.style, "plaster", `${b.kind} ${b.id} at ${x.toFixed(0)},${y.toFixed(0)}`)
  }
  assert.ok(inside > 200, `${inside} buildings in the Cisa's part's cores`)
})

// Regression: OSM centrelines ran up to 3.5 m inside CTR houses; the walls opened a corridor the house drawn did not show.
test("drivable roads never run inside a footprint: where OSM and the CTR disagree, the house gives way", () => {
  const buildings = bucketed(WHOLE.buildings, (b) => b.outer, 0)
  for (const r of WHOLE.roads) {
    if (!isDrivable(r.cls) || r.tunnel === true) continue
    for (const { x, y } of samples(r.pts, 0.5)) {
      const hit = buildings(x, y).find(
        (b) => inRing(x, y, b.outer) && !(b.holes ?? []).some((h) => inRing(x, y, h)),
      )
      assert.equal(
        hit,
        undefined,
        `${r.cls} ${r.id} inside building ${hit?.id} at ${x.toFixed(1)},${y.toFixed(1)}`,
      )
    }
  }
})
